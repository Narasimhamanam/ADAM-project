"""
SHAP Explainability Engine
==========================
Calculates global feature importance and individual sample-level SHAP contributions
for XGBoost, Random Forest, and Logistic Regression models.
Supports native XGBoost TreeSHAP (pred_contribs=True) and shap library fallback.
"""
from __future__ import annotations

from importlib.util import find_spec
from typing import Dict, Any, List, Optional
import numpy as np

from app.core.logging import get_logger

logger = get_logger(__name__)

# shap is optional, and large. It is only loaded when a forest is explained.
HAS_SHAP = find_spec("shap") is not None


def _compute_xgboost_shap(model: Any, X: np.ndarray) -> np.ndarray:
    """Compute exact TreeSHAP values using XGBoost native predictor."""
    import xgboost as xgb
    booster = model.get_booster()
    dmat = xgb.DMatrix(X)
    # pred_contribs=True returns (N, M + 1) where the last column is the bias term
    contribs = booster.predict(dmat, pred_contribs=True)
    # Return feature contributions excluding the last bias column
    return contribs[:, :-1]


def compute_shap_explanations(
    model: Any,
    X_background: np.ndarray,
    feature_names: List[str],
    X_explain: Optional[np.ndarray] = None,
    max_background_samples: int = 100,
) -> Dict[str, Any]:
    """
    Compute global SHAP values across feature background.
    """
    if len(X_background) > max_background_samples:
        indices = np.random.choice(len(X_background), max_background_samples, replace=False)
        bg = X_background[indices]
    else:
        bg = X_background

    if X_explain is None:
        X_explain = bg

    try:
        clf = model
        bg_transformed = bg
        explain_transformed = X_explain

        if hasattr(model, "named_steps"):
            if "scaler" in model.named_steps:
                scaler = model.named_steps["scaler"]
                bg_transformed = scaler.transform(bg)
                explain_transformed = scaler.transform(X_explain)
            clf = model.named_steps.get("classifier", model)

        if hasattr(clf, "get_booster"):
            # Native XGBoost TreeSHAP
            shap_array = _compute_xgboost_shap(clf, explain_transformed)
        elif HAS_SHAP and hasattr(clf, "estimators_"):
            import shap
            explainer = shap.TreeExplainer(clf)
            sv = explainer.shap_values(explain_transformed)
            shap_array = sv[1] if isinstance(sv, list) and len(sv) == 2 else sv
        elif hasattr(clf, "coef_"):
            # Linear model SHAP: (X - mean(X)) * coef
            center = explain_transformed - np.mean(bg_transformed, axis=0)
            shap_array = center * clf.coef_[0]
        else:
            # Tree / Ensemble fallback
            if hasattr(clf, "feature_importances_"):
                imp = clf.feature_importances_
                shap_array = np.tile(imp, (len(explain_transformed), 1))
            else:
                shap_array = np.zeros((len(explain_transformed), len(feature_names)))

        if hasattr(shap_array, "values"):
            shap_array = shap_array.values

        if shap_array.ndim == 3:
            shap_array = shap_array[:, :, 1]

        mean_abs_shap = np.mean(np.abs(shap_array), axis=0)
        mean_shap = np.mean(shap_array, axis=0)
        std_shap = np.std(shap_array, axis=0)

        sorted_indices = np.argsort(mean_abs_shap)[::-1]

        rankings = []
        for rank, idx in enumerate(sorted_indices[:50], 1):
            fname = feature_names[idx] if idx < len(feature_names) else f"feature_{idx}"
            is_clinical = any(term in fname.lower() for term in ["score", "frailty", "scale", "age", "ppi", "inhibitor", "blocker", "indicator"])
            rankings.append({
                "rank": rank,
                "feature": fname,
                "mean_abs_shap": float(mean_abs_shap[idx]),
                "mean_shap": float(mean_shap[idx]),
                "std_shap": float(std_shap[idx]),
                "category": "clinical" if is_clinical else "microbiome_species",
            })

        return {
            "base_value": 0.5,
            "top_features": rankings,
            "total_features_evaluated": len(feature_names),
        }

    except Exception as e:
        logger.error("Failed to compute SHAP values", error=str(e))
        return {
            "error": str(e),
            "top_features": [],
            "total_features_evaluated": 0,
        }


def explain_single_sample(
    model: Any,
    sample_vector: np.ndarray,
    feature_names: List[str],
    X_background: np.ndarray,
    top_k: int = 15,
) -> Dict[str, Any]:
    """
    Compute local SHAP breakdown for a single input patient vector.
    """
    import xgboost as xgb
    if sample_vector.ndim == 1:
        sample_vector = sample_vector.reshape(1, -1)

    try:
        # Check if model is a Pipeline
        raw_model = model
        clf = model
        sample_transformed = sample_vector
        bg_transformed = X_background[:50]

        if hasattr(model, "named_steps"):
            if "scaler" in model.named_steps:
                scaler = model.named_steps["scaler"]
                sample_transformed = scaler.transform(sample_vector)
                bg_transformed = scaler.transform(bg_transformed)
            clf = model.named_steps.get("classifier", model)

        method = "Feature Importance Attribution"
        if hasattr(clf, "get_booster"):
            # Native XGBoost TreeSHAP
            contribs = clf.get_booster().predict(xgb.DMatrix(sample_transformed), pred_contribs=True)
            shap_vec = contribs[0, :-1]
            base_val = float(contribs[0, -1])
            method = "TreeSHAP (XGBoost Native)"
        elif HAS_SHAP and hasattr(clf, "estimators_"):
            import shap
            explainer = shap.TreeExplainer(clf)
            sv = explainer.shap_values(sample_transformed)
            method = "TreeSHAP (Random Forest)"
            # Binary classification in TreeExplainer:
            # - If sv is list of [class_0, class_1], take class 1: sv[1][0]
            # - If sv is 3D ndarray (1, n_features, n_classes), take class 1: sv[0, :, 1]
            # - If sv is 2D ndarray (1, n_features), take sv[0]
            if isinstance(sv, list) and len(sv) >= 2:
                shap_vec = sv[1][0]
            elif isinstance(sv, np.ndarray) and sv.ndim == 3 and sv.shape[-1] >= 2:
                shap_vec = sv[0, :, 1]
            elif isinstance(sv, np.ndarray) and sv.ndim == 2:
                shap_vec = sv[0]
            else:
                shap_vec = np.array(sv).squeeze()
                if shap_vec.ndim == 2 and shap_vec.shape[-1] >= 2:
                    shap_vec = shap_vec[:, 1]

            if hasattr(explainer, "expected_value"):
                ev = explainer.expected_value
                if isinstance(ev, (list, np.ndarray)) and len(ev) >= 2:
                    base_val = float(ev[1])
                elif isinstance(ev, (list, np.ndarray)) and len(ev) > 0:
                    base_val = float(ev[0])
                else:
                    base_val = float(ev)
            else:
                base_val = 0.5
        elif hasattr(clf, "coef_"):
            # Linear model feature attribution: centered scaled value * coefficient
            center = sample_transformed[0] - np.mean(bg_transformed, axis=0)
            shap_vec = center * clf.coef_[0]
            base_val = float(clf.intercept_[0]) if hasattr(clf, "intercept_") else 0.0
            method = "Linear Log-Odds Attribution (Logistic Regression)"
        elif hasattr(clf, "feature_importances_"):
            # Robust Tree/Ensemble feature importance attribution fallback
            center = sample_transformed[0] - np.mean(bg_transformed, axis=0)
            shap_vec = center * clf.feature_importances_
            base_val = 0.5
            method = "Feature Importance Attribution"
        else:
            shap_vec = np.zeros(len(feature_names))
            base_val = 0.5
            method = "Baseline Feature Importance"

        shap_vec = np.asarray(shap_vec, dtype=np.float64).ravel()
        abs_sorted = np.argsort(np.abs(shap_vec))[::-1]

        contributions = []
        for idx in abs_sorted[:top_k]:
            fname = feature_names[idx] if idx < len(feature_names) else f"feature_{idx}"
            # Keep original raw feature value for clinical interpretability
            val = float(sample_vector[0, idx])
            shap_val = float(shap_vec[idx])
            contributions.append({
                "feature": fname,
                "feature_value": val,
                "shap_value": shap_val,
                "impact": "increases_risk" if shap_val > 0 else "decreases_risk",
            })

        # Strict P(Alzheimer's Disease) probability extraction inspecting classes_
        proba = 0.5
        if hasattr(raw_model, "predict_proba"):
            probs = raw_model.predict_proba(sample_vector)[0]
            classes = getattr(raw_model, "classes_", getattr(clf, "classes_", None))
            if classes is not None and 1 in list(classes):
                ad_idx = list(classes).index(1)
                proba = float(probs[ad_idx])
            elif len(probs) >= 2:
                proba = float(probs[1])
            else:
                proba = float(probs[0])

        return {
            "prediction_probability": proba,
            "prediction_binary": int(proba >= 0.5),
            "base_value": base_val,
            "method": method,
            "feature_contributions": contributions,
        }

    except Exception as e:
        logger.error("Failed to compute single sample explanation", error=str(e))
        proba = 0.5
        try:
            if hasattr(model, "predict_proba"):
                probs = model.predict_proba(sample_vector)[0]
                classes = getattr(model, "classes_", None)
                if classes is not None and 1 in list(classes):
                    ad_idx = list(classes).index(1)
                    proba = float(probs[ad_idx])
                elif len(probs) >= 2:
                    proba = float(probs[1])
                else:
                    proba = float(probs[0])
        except Exception:
            proba = 0.5

        contributions = []
        try:
            clf = getattr(model, "named_steps", {}).get("classifier", model)
            if hasattr(clf, "feature_importances_"):
                imp = clf.feature_importances_
                center = sample_vector[0] - np.mean(X_background[:50], axis=0)
                diff = center * imp
                abs_sorted = np.argsort(np.abs(diff))[::-1]
                for idx in abs_sorted[:top_k]:
                    fname = feature_names[idx] if idx < len(feature_names) else f"feature_{idx}"
                    val = float(sample_vector[0, idx])
                    sval = float(diff[idx])
                    contributions.append({
                        "feature": fname,
                        "feature_value": val,
                        "shap_value": sval,
                        "impact": "increases_risk" if sval > 0 else "decreases_risk",
                    })
        except Exception:
            pass

        return {
            "error": str(e),
            "prediction_probability": proba,
            "prediction_binary": int(proba >= 0.5),
            "base_value": 0.5,
            "feature_contributions": contributions,
        }
