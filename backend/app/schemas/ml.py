"""
Pydantic Schemas for Machine Learning & SHAP APIs
=================================================
"""
from __future__ import annotations

from typing import List, Dict, Any, Optional, Literal
from pydantic import BaseModel, Field, ConfigDict


class RocPoint(BaseModel):
    fpr: float
    tpr: float


class ModelMetrics(BaseModel):
    accuracy: float
    auc: Optional[float]
    f1_score: float
    precision: float
    recall: float
    confusion_matrix: List[List[int]]
    roc_curve: Optional[List[RocPoint]] = None


class TopFeatureImportance(BaseModel):
    feature: str
    importance: float


class ExperimentRecord(BaseModel):
    model: str
    seed: int
    experiment_number: int
    accuracy: float
    auc: float
    f1_score: float


class ModelBenchmark(BaseModel):
    experiment_count: int
    mean_accuracy: float
    std_accuracy: float
    mean_auc: float
    std_auc: float
    mean_f1: float
    std_f1: float
    best_auc: float
    best_f1: float
    experiments: List[ExperimentRecord]


class BenchmarkSummaryResponse(BaseModel):
    total_experiments: int
    models: Dict[str, ModelBenchmark]


class TrainRequest(BaseModel):
    model_name: Literal["xgboost", "randomforest", "logisticregression"] = Field(default="xgboost", description="xgboost | randomforest | logisticregression")
    seed: int = Field(default=42, description="Random seed for subject-level split")
    test_size: float = Field(default=0.25, ge=0.1, le=0.4, description="Test split fraction (0.1 to 0.4)")
    params: Optional[Dict[str, Any]] = Field(default=None, description="Optional hyperparameter overrides")


class TrainResponse(BaseModel):
    model_id: str
    model_name: str
    seed: int
    metrics: ModelMetrics
    top_features: List[TopFeatureImportance]
    train_samples_count: int
    test_samples_count: int
    feature_count: int


class PredictRequest(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    model_name: Optional[Literal["xgboost", "randomforest", "logisticregression"]] = Field(default="xgboost", description="xgboost | randomforest | logisticregression")
    sample_id: Optional[str] = Field(default=None, description="Optional existing Sample ID to score")
    features: Optional[Dict[str, float]] = Field(default=None, description="Custom feature values dictionary")


class FeatureContribution(BaseModel):
    feature: str
    feature_value: float
    shap_value: float
    impact: str


class PredictResponse(BaseModel):
    model_name: str
    sample_id: Optional[str] = None
    alzheimers_risk_probability: float
    predicted_label: int
    alzheimers_prediction: Optional[int] = None
    risk_level: str
    confidence: float = 0.0
    feature_contributions: List[FeatureContribution]
    # True when the model was fitted with this participant's samples, so the score is not an independent test.
    fitted_with_participant: Optional[bool] = None

    def __init__(self, **data: Any):
        if "alzheimers_prediction" not in data and "predicted_label" in data:
            data["alzheimers_prediction"] = data["predicted_label"]
        super().__init__(**data)


class GroundTruthDetail(BaseModel):
    label: int
    diagnosis: str
    display_label: str


class PatientMetadata(BaseModel):
    age: Optional[float] = None
    gender: Optional[str] = None
    day: Optional[int] = None
    frailty_scale: Optional[float] = None
    malnutrition_score: Optional[float] = None
    ppi_medication: bool = False
    abx6mo: Optional[bool] = None


class PredictionDetail(BaseModel):
    model: str
    model_name: str
    label: int
    display_label: str
    probability_ad: float
    risk_percent: float
    classification: str
    confidence: float


class EvaluationDetail(BaseModel):
    status: str            # "True Positive", "True Negative", "False Positive", "False Negative"
    correct: bool
    status_detail: str     # "True Positive (Correct Detection)", etc.


class ExplanationDetail(BaseModel):
    method: str
    base_value: float
    shap_features: List[FeatureContribution]


class SamplePredictionResponse(BaseModel):
    sample_id: str
    subject_id: str
    ground_truth: GroundTruthDetail
    patient: PatientMetadata
    prediction: PredictionDetail
    evaluation: EvaluationDetail
    features: Dict[str, Any]
    explainability: ExplanationDetail

    # Backwards-compatibility fields for PredictResponse consumers
    model_name: str
    alzheimers_risk_probability: float
    predicted_label: int
    alzheimers_prediction: int
    risk_level: str
    confidence: float
    feature_contributions: List[FeatureContribution]



class ShapFeatureRank(BaseModel):
    rank: int
    feature: str
    mean_abs_shap: float
    mean_shap: float
    std_shap: float
    category: str


class ShapGlobalResponse(BaseModel):
    total_biomarkers: int
    rankings: List[ShapFeatureRank]


class WorkflowExecuteRequest(BaseModel):
    evidence_query: Optional[str] = Field(default=None, min_length=1, max_length=500, pattern=r"\S")
    include_automatic_terms: bool = True
    sample_id: str = Field(..., description="Target sample ID to run through the complete ADAM multi-agent workflow")


class MetricImprovementItem(BaseModel):
    adam: Optional[float] = None
    xgboost: Optional[float] = None
    absolute_improvement: Optional[float] = None
    relative_improvement_pct: Optional[float] = None
    status: str = "Evaluated"


class PerformanceComparisonResponse(BaseModel):
    published_benchmark: Dict[str, Any]
    current_evaluation: Dict[str, Any]
    ablation_study: Optional[Dict[str, Any]] = None
    efficiency_metrics: Optional[Dict[str, Any]] = None
    active_protocol: Optional[str] = "full_cohort"
    active_seed: Optional[int] = 42


