"""
Machine Learning Models & Evaluation Engine
===========================================
Supports XGBoost, Random Forest, and Logistic Regression with comprehensive
evaluation metrics, confusion matrix, ROC curves, and model serialization.
"""
from __future__ import annotations

import os
import hashlib
import json
import tempfile
from typing import Dict, Any, Optional, List
import numpy as np
import joblib

from app.core.logging import get_logger

logger = get_logger(__name__)

MODELS_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "saved_models")
os.makedirs(MODELS_DIR, exist_ok=True)


def normalize_model_name(name: str) -> str:
    key = name.lower().replace("-", "").replace("_", "").replace(" ", "")
    aliases = {"xgb": "xgboost", "rf": "randomforest", "lr": "logisticregression"}
    key = aliases.get(key, key)
    if key not in {"xgboost", "randomforest", "logisticregression"}:
        raise ValueError("Unsupported model name")
    return key


def training_fingerprint(X, y, features, seed=42, params=None) -> str:
    digest = hashlib.sha256(json.dumps([list(features), int(seed), params or {}], sort_keys=True).encode())
    for values in (X, y):
        array = np.ascontiguousarray(values, dtype=np.float64)
        digest.update(str(array.shape).encode())
        digest.update(array.tobytes())
    return digest.hexdigest()


def get_model_instance(model_name: str, params: Optional[Dict[str, Any]] = None, seed: int = 42, scale_pos_weight: float = 1.0) -> Any:
    """Instantiate a model with appropriate default/configured hyperparameters."""
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.linear_model import LogisticRegression
    from xgboost import XGBClassifier
    model_key = normalize_model_name(model_name)
    params = params or {}

    if "xgboost" in model_key or "xgb" in model_key:
        default_params = {
            "objective": "binary:logistic",
            "eval_metric": "logloss",
            "scale_pos_weight": scale_pos_weight,
            "random_state": seed,
            "n_estimators": 100,
            "max_depth": 6,
            "learning_rate": 0.1,
            "subsample": 0.8,
            "colsample_bytree": 0.8,
            "n_jobs": 1,
        }
        default_params.update(params)
        return XGBClassifier(**default_params)

    elif "randomforest" in model_key or "rf" in model_key:
        default_params = {
            "n_estimators": 100,
            "max_depth": 10,
            "class_weight": "balanced",
            "random_state": seed,
            "n_jobs": 1,  # Keep single-threaded to prevent thread exhaustion in memory-constrained containers
        }
        default_params.update(params)
        return RandomForestClassifier(**default_params)

    elif "logistic" in model_key or "lr" in model_key:
        # Standardized Pipeline with liblinear solver (matching original ADAM research methodology)
        # Prevents numerical ill-conditioning, extreme iterations, and process freezing on unscaled 1044-dim features
        default_params = {
            "penalty": "l2",
            "C": 0.1,
            "class_weight": "balanced",
            "solver": "liblinear",
            "max_iter": 1000,
            "random_state": seed,
        }
        default_params.update(params)
        return Pipeline([
            ("scaler", StandardScaler()),
            ("classifier", LogisticRegression(**default_params)),
        ])

    else:
        raise ValueError(f"Unsupported model: {model_name}. Choose 'xgboost', 'randomforest', or 'logisticregression'.")


def evaluate_model(
    model: Any,
    X_test: np.ndarray,
    y_test: np.ndarray,
) -> Dict[str, Any]:
    """Compute comprehensive performance metrics and ROC curve points."""
    from sklearn.metrics import accuracy_score, roc_auc_score, f1_score, precision_score, recall_score, confusion_matrix, roc_curve
    y_pred_proba = model.predict_proba(X_test)[:, 1] if hasattr(model, "predict_proba") else model.predict(X_test)
    y_pred = (y_pred_proba >= 0.5).astype(int)

    acc = float(accuracy_score(y_test, y_pred))
    auc = float(roc_auc_score(y_test, y_pred_proba)) if len(np.unique(y_test)) > 1 else None
    f1 = float(f1_score(y_test, y_pred, zero_division=0))
    prec = float(precision_score(y_test, y_pred, zero_division=0))
    rec = float(recall_score(y_test, y_pred, zero_division=0))

    cm = confusion_matrix(y_test, y_pred, labels=[0, 1]).tolist()
    
    # Compute ROC Curve (downsampled for lightweight JSON payload)
    roc_points = []
    if auc is not None:
        fpr, tpr, _ = roc_curve(y_test, y_pred_proba)
        indices = np.linspace(0, len(fpr) - 1, min(50, len(fpr)), dtype=int)
        roc_points = [{"fpr": float(fpr[i]), "tpr": float(tpr[i])} for i in indices]

    return {
        "accuracy": acc,
        "auc": auc,
        "f1_score": f1,
        "precision": prec,
        "recall": rec,
        "confusion_matrix": cm,
        "roc_curve": roc_points[:50],  # Keep max 50 points
    }


def train_and_evaluate(
    model_name: str,
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_test: np.ndarray,
    y_test: np.ndarray,
    feature_names: List[str],
    params: Optional[Dict[str, Any]] = None,
    seed: int = 42,
    scale_pos_weight: float = 1.0,
    save_model: bool = True,
) -> Dict[str, Any]:
    """Train model, evaluate metrics, compute feature importances, and optionally serialize."""
    from sklearn.pipeline import Pipeline
    model = get_model_instance(model_name, params=params, seed=seed, scale_pos_weight=scale_pos_weight)
    
    model.fit(X_train, y_train)
    metrics = evaluate_model(model, X_test, y_test)

    # Feature importance extraction (handling both raw estimators and Pipelines)
    effective_clf = model.named_steps["classifier"] if isinstance(model, Pipeline) and "classifier" in model.named_steps else model

    importances = []
    if hasattr(effective_clf, "feature_importances_"):
        raw_imp = effective_clf.feature_importances_
        sorted_indices = np.argsort(raw_imp)[::-1]
        for idx in sorted_indices[:30]:
            importances.append({
                "feature": feature_names[idx],
                "importance": float(raw_imp[idx]),
            })
    elif hasattr(effective_clf, "coef_"):
        raw_coef = np.abs(effective_clf.coef_[0])
        sorted_indices = np.argsort(raw_coef)[::-1]
        for idx in sorted_indices[:30]:
            importances.append({
                "feature": feature_names[idx],
                "importance": float(raw_coef[idx]),
            })

    model_id = f"{normalize_model_name(model_name)}_seed{seed}"
    model_path = None

    if save_model:
        model_path = os.path.join(MODELS_DIR, f"{model_id}.joblib")
        artifact = {
            "model": model,
            "model_name": model_name,
            "feature_names": feature_names,
            "seed": seed,
            "metrics": metrics,
            "training_fingerprint": training_fingerprint(X_train, y_train, feature_names, seed, params),
        }
        fd, temporary = tempfile.mkstemp(dir=MODELS_DIR, suffix=".joblib.tmp")
        os.close(fd)
        try:
            joblib.dump(artifact, temporary)
            os.replace(temporary, model_path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
        logger.info("Saved trained model artifact", model_id=model_id, path=model_path)

    return {
        "model_id": model_id,
        "model_name": model_name,
        "seed": seed,
        "metrics": metrics,
        "top_features": importances,
        "model_path": model_path,
        "model_obj": model,
    }


def load_saved_model(model_name: str, seed: int = 42) -> Optional[Dict[str, Any]]:
    """Load a trained model artifact from the saved_models directory if present."""
    m_clean = normalize_model_name(model_name)
    candidate_names = [
        f"{m_clean}_seed{seed}.joblib",
    ]
    for name in candidate_names:
        p = os.path.join(MODELS_DIR, name)
        if os.path.exists(p):
            try:
                data = joblib.load(p)
                logger.info("Loaded model artifact from disk", path=p, model_name=model_name)
                return data
            except Exception as e:
                logger.warning("Failed to deserialize model artifact", path=p, error=str(e))
    return None
