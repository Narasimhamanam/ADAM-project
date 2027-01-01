"""
Single Source of Truth Prediction Service
==========================================
Coordinates real dataset retrieval, trained model inference, sample-specific
SHAP / linear explanations, and dynamic clinical evaluation for individual cohort samples.

Guarantees:
- Zero fabricated, mocked, or randomized metrics.
- Ground truth is strictly retrieved from the real dataset.
- Model probabilities strictly reflect P(Alzheimer's Disease) (class 1).
- Confusion status (TP / TN / FP / FN) is calculated dynamically.
- Demographics and microbiome features belong strictly to the requested sample.
"""
from __future__ import annotations

import asyncio
import threading
from typing import Dict, Any, Optional
import numpy as np
import pandas as pd
from fastapi import HTTPException, status

from app.core.logging import get_logger
from app.ml.data_loader import load_dataset_df, preprocess_and_split
from app.ml.models import train_and_evaluate, load_saved_model, training_fingerprint, normalize_model_name
from app.ml.shap_engine import explain_single_sample
from app.schemas.ml import (
    FeatureContribution,
    PredictRequest,
    PredictResponse,
    GroundTruthDetail,
    PatientMetadata,
    PredictionDetail,
    EvaluationDetail,
    ExplanationDetail,
    SamplePredictionResponse,
)

logger = get_logger(__name__)

# Global model cache to avoid re-training during interactive browsing
_LOADED_MODELS: Dict[str, Any] = {}
_MODEL_LOCK = threading.RLock()
_CACHED_SPLIT: Optional[Dict[str, Any]] = None


def get_cached_split(seed: int = 42) -> Dict[str, Any]:
    """Cache data split in memory for fast prediction & SHAP."""
    global _CACHED_SPLIT
    if _CACHED_SPLIT is None or _CACHED_SPLIT.get("seed") != seed:
        df = load_dataset_df()
        _CACHED_SPLIT = preprocess_and_split(df, seed=seed)
    return _CACHED_SPLIT


def fitted_with(sample_id: Optional[str]) -> Optional[bool]:
    """True when the single-sample models were fitted with this participant's samples. None if unknown."""
    split = get_cached_split(seed=42)
    return True if sample_id in split["train_sample_ids"] else False if sample_id in split["test_sample_ids"] else None


def canonicalize_model_name(raw_name: Optional[str]) -> tuple[str, str]:
    key = normalize_model_name(raw_name or "xgboost")
    return key, {"xgboost": "XGBoost", "randomforest": "Random Forest", "logisticregression": "Logistic Regression"}[key]


def get_or_load_model(model_key: str, split: Dict[str, Any]) -> Any:
    """Serialize initialization and require exact model-training provenance."""
    model_key = normalize_model_name(model_key)
    names, seed = split["feature_columns"], split["seed"]
    fingerprint = training_fingerprint(split["X_train"], split["y_train"], names, seed)
    with _MODEL_LOCK:
        cached = _LOADED_MODELS.get(model_key, {})
        if cached.get("training_fingerprint") == fingerprint:
            return cached["model"]
        saved = load_saved_model(model_key, seed=seed)
        if saved and saved.get("training_fingerprint") == fingerprint and saved.get("feature_names") == names:
            _LOADED_MODELS[model_key] = saved
            return saved["model"]
        result = train_and_evaluate(
            model_key, split["X_train"], split["y_train"], split["X_test"], split["y_test"],
            names, seed=seed, scale_pos_weight=split["scale_pos_weight"],
        )
        _LOADED_MODELS[model_key] = {"model": result["model_obj"], "feature_names": names,
                                    "training_fingerprint": fingerprint}
        return result["model_obj"]


async def get_sample_prediction_details(
    sample_id: str,
    model_name: str = "xgboost",
) -> SamplePredictionResponse:
    """
    Execute end-to-end model inference and explanation for a real cohort record.
    Single Source of Truth for the Actual Ground Truth vs Model Prediction view.
    """
    clean_id = sample_id.strip().upper()
    df = load_dataset_df()
    matching = df[df["Sample ID"] == clean_id]

    if matching.empty:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sample '{clean_id}' not found in 335-participant research cohort.",
        )

    row = matching.iloc[0]
    canonical_key, display_model_name = canonicalize_model_name(model_name)

    # 1. Ground Truth Extraction
    raw_ad = row.get("Alzheimers")
    if pd.isna(raw_ad):
        raise HTTPException(status_code=422, detail="Ground truth is unavailable for this sample")
    else:
        gt_label = int(float(raw_ad))

    gt_diagnosis = "Alzheimer's Disease" if gt_label == 1 else "Cognitively Normal (Control)"
    gt_display = "Positive" if gt_label == 1 else "Control"
    ground_truth = GroundTruthDetail(
        label=gt_label,
        diagnosis=gt_diagnosis,
        display_label=gt_display,
    )

    # 2. Patient Clinical Metadata Extraction
    study_id = str(row.get("study_id", clean_id))
    age_val = float(row.get("age")) if pd.notnull(row.get("age")) else None
    cfs_val = float(row.get("clinical_frailty_scale")) if pd.notnull(row.get("clinical_frailty_scale")) else None
    malnut_val = float(row.get("malnutrition_indicator_sco")) if pd.notnull(row.get("malnutrition_indicator_sco")) else None
    
    # Check PPI medication with case insensitivity
    ppi_raw = row.get("PPI") if "PPI" in row else row.get("ppi", 0.0)
    ppi_bool = bool(float(ppi_raw) == 1.0) if pd.notnull(ppi_raw) else False

    male_val = float(row.get("male")) if pd.notnull(row.get("male")) else None
    gender_str = "Male" if male_val == 1.0 else "Female" if male_val == 0.0 else None
    day_val = int(row.get("day", 0)) if pd.notnull(row.get("day")) else 0
    abx_raw = row.get("abx6mo") if "abx6mo" in row else None
    abx_bool = bool(float(abx_raw) == 1.0) if pd.notnull(abx_raw) else None

    patient_meta = PatientMetadata(
        age=age_val,
        gender=gender_str,
        day=day_val,
        frailty_scale=cfs_val,
        malnutrition_score=malnut_val,
        ppi_medication=ppi_bool,
        abx6mo=abx_bool,
    )

    # 3. Model Inference & Sample-Specific Explainability
    split = get_cached_split(seed=42)
    feature_names = split["feature_columns"]
    model = await asyncio.to_thread(get_or_load_model, canonical_key, split)

    # Build exact feature vector from dataset row matching training columns
    feature_vals = []
    for col in feature_names:
        if col in row:
            val = pd.to_numeric(row[col], errors="coerce")
            feature_vals.append(0.0 if pd.isna(val) else float(val))
        else:
            feature_vals.append(0.0)
    vector = np.array(feature_vals, dtype=np.float64)

    # Run explanation and prediction in background thread
    explanation = await asyncio.to_thread(
        explain_single_sample,
        model=model,
        sample_vector=vector,
        feature_names=feature_names,
        X_background=split["X_train"],
        top_k=20,
    )

    prob_ad = float(explanation["prediction_probability"])
    pred_label = int(explanation["prediction_binary"])
    risk_percent = round(prob_ad * 100.0, 1)
    confidence = round(float(max(prob_ad, 1.0 - prob_ad)), 4)
    classification = "High Risk" if prob_ad >= 0.65 else "Moderate Risk" if prob_ad >= 0.35 else "Low Risk"
    pred_display = "Predicted Positive" if pred_label == 1 else "Predicted Negative (Control)"

    prediction_detail = PredictionDetail(
        model=display_model_name,
        model_name=canonical_key,
        label=pred_label,
        display_label=pred_display,
        probability_ad=prob_ad,
        risk_percent=risk_percent,
        classification=classification,
        confidence=confidence,
    )

    # 4. Dynamic Evaluation Calculation (TP, TN, FP, FN)
    is_correct = bool(gt_label == pred_label)
    if gt_label == 1 and pred_label == 1:
        status_code = "True Positive"
        status_detail = "True Positive (Correct Detection)"
    elif gt_label == 0 and pred_label == 0:
        status_code = "True Negative"
        status_detail = "True Negative (Correct Control)"
    elif gt_label == 0 and pred_label == 1:
        status_code = "False Positive"
        status_detail = "False Positive (Over-predicted)"
    elif gt_label == 1 and pred_label == 0:
        status_code = "False Negative"
        status_detail = "False Negative (Under-predicted)"
    else:
        status_code = "Unknown"
        status_detail = "Evaluation Inconclusive"

    evaluation_detail = EvaluationDetail(
        status=status_code,
        correct=is_correct,
        status_detail=status_detail,
    )

    # 5. Explanations and Biomarkers
    contributions = [
        FeatureContribution(
            feature=c["feature"],
            feature_value=c["feature_value"],
            shap_value=c["shap_value"],
            impact=c["impact"],
        )
        for c in explanation["feature_contributions"]
    ]

    explainability_detail = ExplanationDetail(
        method=explanation.get("method", "Sample-Specific Feature Contribution"),
        base_value=float(explanation.get("base_value", 0.5)),
        shap_features=contributions,
    )

    features_dict = {
        "evaluated_features_count": len(feature_names),
        "top_biomarkers": [
            {
                "feature": c["feature"],
                "value": c["feature_value"],
                "shap": c["shap_value"],
                "impact": c["impact"],
            }
            for c in explanation["feature_contributions"][:10]
        ],
    }

    return SamplePredictionResponse(
        sample_id=clean_id,
        subject_id=study_id,
        ground_truth=ground_truth,
        patient=patient_meta,
        prediction=prediction_detail,
        evaluation=evaluation_detail,
        features=features_dict,
        explainability=explainability_detail,
        # Backwards compatibility fields
        model_name=canonical_key,
        alzheimers_risk_probability=prob_ad,
        predicted_label=pred_label,
        alzheimers_prediction=pred_label,
        risk_level=classification,
        confidence=confidence,
        feature_contributions=contributions,
    )


async def predict_one(payload: PredictRequest) -> PredictResponse:
    """Score one recorded sample, or one set of values, and explain the score."""
    try:
        model_name = (payload.model_name or "xgboost").lower()
        split = get_cached_split(seed=42)
        feature_names = split["feature_columns"]

        model = await asyncio.to_thread(get_or_load_model, model_name, split)

        # Extract and sanitize sample vector matching exact training feature order
        if payload.sample_id:
            df = load_dataset_df()
            matching = df[df["Sample ID"] == payload.sample_id]
            if matching.empty:
                raise HTTPException(status_code=404, detail=f"Sample ID {payload.sample_id} not found in cohort")
            
            sample_row = matching.iloc[0]
            feature_vals = []
            for col in feature_names:
                if col in sample_row:
                    val = pd.to_numeric(sample_row[col], errors="coerce")
                    feature_vals.append(0.0 if pd.isna(val) else float(val))
                else:
                    feature_vals.append(0.0)
            vector = np.array(feature_vals, dtype=np.float64)
            sample_id = payload.sample_id
        elif payload.features:
            feature_vals = []
            for col in feature_names:
                val = pd.to_numeric(payload.features.get(col, 0.0), errors="coerce")
                feature_vals.append(0.0 if pd.isna(val) else float(val))
            vector = np.array(feature_vals, dtype=np.float64)
            sample_id = "custom_profile"
        else:
            # Default to first test sample
            vector = split["X_test"][0]
            sample_id = split["test_sample_ids"][0] if split.get("test_sample_ids") else "test_sample_0"

        # Compute SHAP explanation and probabilities in background thread to avoid event loop starving
        explanation = await asyncio.to_thread(
            explain_single_sample,
            model=model,
            sample_vector=vector,
            feature_names=feature_names,
            X_background=split["X_train"],
            top_k=15,
        )

        proba = float(explanation["prediction_probability"])
        label = int(explanation["prediction_binary"])
        confidence = float(max(proba, 1.0 - proba))
        risk_level = "High Risk" if proba >= 0.65 else "Moderate Risk" if proba >= 0.35 else "Low Risk"

        logger.info(
            "Executed ML inference",
            model_name=model_name,
            sample_id=sample_id,
            vector_shape=vector.shape,
            risk_probability=round(proba, 4),
            predicted_label=label,
            confidence=round(confidence, 4),
        )

        contributions = [
            FeatureContribution(
                feature=c["feature"],
                feature_value=c["feature_value"],
                shap_value=c["shap_value"],
                impact=c["impact"],
            )
            for c in explanation["feature_contributions"]
        ]

        return PredictResponse(
            model_name=model_name,
            sample_id=sample_id,
            alzheimers_risk_probability=proba,
            predicted_label=label,
            alzheimers_prediction=label,
            risk_level=risk_level,
            confidence=confidence,
            feature_contributions=contributions,
            fitted_with_participant=fitted_with(payload.sample_id),
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Prediction failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Prediction failed: {str(e)}",
        )
