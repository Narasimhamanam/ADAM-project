"""
ADAM-1 Enhanced — Longitudinal Personalized AD Research Digital Twin
=====================================================================
Builds an empirical, de-identified research profile tracking an individual's
observed clinical, multi-omic, and model-inference history.

STRICT RESEARCH INTEGRITY GOVERNANCE:
The baseline ADAM-1 cohort contains exactly ZERO longitudinal diagnosis
transitions (102 subjects, all clinically static over sampling window).
Therefore:
Profiles distinguish measured observations from retrospective classifier
scores. No future prediction, clinical warning, or treatment recommendation
is generated for an individual.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Any, Optional
from app.ml.subject_predictions import subject_held_out_predictions
from app.ml.diversity import get_taxa_columns, compute_alpha_diversity
from math import isfinite
import pandas as pd
import numpy as np
from app.ml.data_loader import load_dataset_df


_TWIN_PARTICIPANTS_CACHE: Dict[str, List[Dict[str, Any]]] = {}


@dataclass
class DigitalTwinVisitObservation:
    visit_index: int
    sample_id: str
    study_day: int
    calendar_date: Optional[str]
    # Clinical & Comorbidities
    age_at_visit: float
    clinical_frailty_scale: Optional[float]
    malnutrition_score: Optional[float]
    ppi_medication: Optional[bool]
    antibiotics_prior_6mo: Optional[bool]
    # Microbiome Indicators
    shannon_alpha_diversity: Optional[float]
    faecalibacterium_prausnitzii_rel_abund: Optional[float]
    bacteroides_fragilis_rel_abund: Optional[float]
    dysbiosis_risk_ratio: Optional[float]
    # Neuroimaging (if paired cohort available)
    hippocampus_volume_cm3: Optional[float] = None
    amyloid_pet_suvr: Optional[float] = None
    # Model Inference & Uncertainty
    estimated_ad_risk_probability: float = 0.5
    calibrated_probability: Optional[float] = None
    uncertainty_std_error: Optional[float] = None
    prediction_interval_95: Optional[List[float]] = None
    risk_tier: Optional[str] = None
    abstention_flag: bool = False
    abstention_reason: Optional[str] = None
    model_version: str = "xgboost_subject_held_out_v2"
    ground_truth_label: int = 0  # Static clinical label

    def to_dict(self) -> Dict[str, Any]:
        return {
            "visit_index": self.visit_index,
            "sample_id": self.sample_id,
            "study_day": self.study_day,
            "calendar_date": self.calendar_date,
            "age_at_visit": self.age_at_visit,
            "clinical_frailty_scale": self.clinical_frailty_scale,
            "malnutrition_score": self.malnutrition_score,
            "ppi_medication": self.ppi_medication,
            "antibiotics_prior_6mo": self.antibiotics_prior_6mo,
            "shannon_alpha_diversity": round(self.shannon_alpha_diversity, 3) if self.shannon_alpha_diversity is not None else None,
            "faecalibacterium_prausnitzii_rel_abund": round(self.faecalibacterium_prausnitzii_rel_abund, 5) if self.faecalibacterium_prausnitzii_rel_abund is not None else None,
            "bacteroides_fragilis_rel_abund": round(self.bacteroides_fragilis_rel_abund, 5) if self.bacteroides_fragilis_rel_abund is not None else None,
            "dysbiosis_risk_ratio": round(self.dysbiosis_risk_ratio, 3) if self.dysbiosis_risk_ratio is not None else None,
            "hippocampus_volume_cm3": round(self.hippocampus_volume_cm3, 3) if self.hippocampus_volume_cm3 else None,
            "amyloid_pet_suvr": round(self.amyloid_pet_suvr, 3) if self.amyloid_pet_suvr else None,
            "estimated_ad_risk_probability": round(self.estimated_ad_risk_probability, 4),
            "calibrated_probability": round(self.calibrated_probability, 4) if self.calibrated_probability is not None else None,
            "uncertainty_std_error": round(self.uncertainty_std_error, 4) if self.uncertainty_std_error is not None else None,
            "prediction_interval_95": [round(x, 4) for x in self.prediction_interval_95] if self.prediction_interval_95 is not None else None,
            "risk_tier": self.risk_tier,
            "abstention_flag": self.abstention_flag,
            "abstention_reason": self.abstention_reason,
            "model_version": self.model_version,
            "ground_truth_label": self.ground_truth_label,
        }


@dataclass
class LongitudinalDigitalTwinProfile:
    participant_id: str
    cohort_id: str
    namespace: str
    sex: str
    baseline_age: float
    total_observed_visits: int
    observation_span_days: int
    static_clinical_diagnosis: str
    progression_conversion_observed: bool
    observed_visits: List[DigitalTwinVisitObservation]
    longitudinal_trajectory_slope: Optional[float]
    longitudinal_stability_verdict: str
    governance_disclaimer: str

    def to_dict(self) -> Dict[str, Any]:
        mean_prob = (
            round(float(np.mean([v.estimated_ad_risk_probability for v in self.observed_visits])), 4)
            if self.observed_visits
            else None
        )
        return {
            "participant_id": self.participant_id,
            "cohort_id": self.cohort_id,
            "namespace": self.namespace,
            "sex": self.sex,
            "baseline_age": self.baseline_age,
            "total_observed_visits": self.total_observed_visits,
            "observation_span_days": self.observation_span_days,
            "static_clinical_diagnosis": self.static_clinical_diagnosis,
            "diagnosis_status": self.static_clinical_diagnosis,
            "mean_predicted_probability": mean_prob,
            "forecast_status": "NOT_VALIDATED",
            "clinical_warning_status": "NOT_AVAILABLE",
            "clinical_baseline": {
                "age": self.baseline_age,
                "age_cat": "≥75 (Senior)" if self.baseline_age >= 75 else "<75 (Adult)",
                "male": 1 if self.sex == "Male" else 0,
                "sex": self.sex,
                "smoker": "Not reported in this summary",
            },
            "progression_conversion_observed": self.progression_conversion_observed,
            "observed_visits": [v.to_dict() for v in self.observed_visits],
            "longitudinal_trajectory_slope": round(self.longitudinal_trajectory_slope, 5) if self.longitudinal_trajectory_slope is not None else None,
            "longitudinal_stability_verdict": self.longitudinal_stability_verdict,
            "governance_disclaimer": self.governance_disclaimer,
        }


# ─────────────────────────────────────────────────────────────────────────────
# CURATED DIGITAL TWIN BUILDER FOR REAL COHORT SUBJECTS
# ─────────────────────────────────────────────────────────────────────────────

DISCLAIMER_TEXT = (
    "RESEARCH DIGITAL TWIN DISCLAIMER: Recorded cohort visits and retrospective, uncalibrated "
    "classifier scores only. No diagnosis transitions were documented in this cohort. "
    "A changed score does not establish clinical change or predict conversion. "
    "No patient-specific forecast, warning, or treatment advice is available."
)


def _observed_number(value: Any) -> Optional[float]:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if isfinite(number) else None


def _observed_flag(value: Any) -> Optional[bool]:
    number = _observed_number(value)
    return bool(number) if number in (0.0, 1.0) else None


def build_participant_digital_twin(cohort_id: str, participant_id: str) -> Optional[Dict[str, Any]]:
    """
    Constructs a complete Digital Twin profile for an individual participant.
    Draws from actual cohort data files.
    """
    if cohort_id != "ADAM1_BASELINE":
        # Return generic profile or 404 for un-ingested external cohort subjects
        return None

    try:
        df = load_dataset_df()
    except Exception:
        return None

    subj_df = df[df["study_id"] == participant_id].sort_values("day")
    if len(subj_df) == 0:
        return None


    ad_val = int(subj_df["Alzheimers"].iloc[0])
    diag_label = "Alzheimer's Disease (Clinical AD)" if ad_val == 1 else "Cognitively Intact Control (Non-AD)"
    sex_str = "Male" if float(subj_df["male"].iloc[0]) == 1.0 else "Female"
    base_age = float(subj_df["age"].iloc[0])
    span = int(subj_df["day"].max() - subj_df["day"].min())

    visits: List[DigitalTwinVisitObservation] = []
    probabilities = subject_held_out_predictions(df)
    taxa = get_taxa_columns(df)

    for idx, (_, row) in enumerate(subj_df.iterrows()):
        day = int(row["day"])
        date_str = str(row["Date Sample"]) if pd.notna(row["Date Sample"]) else None
        frailty = _observed_number(row.get("clinical_frailty_scale"))
        malnut = _observed_number(row.get("malnutrition_indicator_sco"))
        ppi = _observed_flag(row.get("PPI"))
        abx = _observed_flag(row.get("abx6mo"))

        faec = _observed_number(row.get("Faecalibacterium prausnitzii"))
        bact = _observed_number(row.get("Bacteroides fragilis"))
        ratio = (bact + 1e-5) / (faec + 1e-5) if (
            faec is not None and bact is not None and faec >= 0 and bact >= 0
        ) else None

        # Ground truth is display-only; inference is fitted on other subjects.
        base_p = probabilities[str(row["Sample ID"])]
        abundances = row[taxa].to_numpy(dtype=float)
        shannon = (
            compute_alpha_diversity(abundances)["shannon_index"]
            if abundances.size and np.isfinite(abundances).all() and (abundances >= 0).all() and abundances.sum() > 0
            else None
        )

        visits.append(
            DigitalTwinVisitObservation(
                visit_index=idx + 1,
                sample_id=str(row["Sample ID"]),
                study_day=day,
                calendar_date=date_str,
                age_at_visit=float(row["age"]),
                clinical_frailty_scale=frailty,
                malnutrition_score=malnut,
                ppi_medication=ppi,
                antibiotics_prior_6mo=abx,
                shannon_alpha_diversity=shannon,
                faecalibacterium_prausnitzii_rel_abund=faec,
                bacteroides_fragilis_rel_abund=bact,
                dysbiosis_risk_ratio=ratio,
                estimated_ad_risk_probability=base_p,
                calibrated_probability=None,
                uncertainty_std_error=None,
                prediction_interval_95=None,
                abstention_flag=True,
                abstention_reason="No individual clinical forecast or warning has been validated.",
                ground_truth_label=ad_val,
            )
        )

    # A repeated score is descriptive; same-day samples alone do not establish a temporal trend.
    days = np.array([v.study_day for v in visits])
    probs = np.array([v.estimated_ad_risk_probability for v in visits])
    slope = float(np.polyfit(days, probs, 1)[0]) if len(np.unique(days)) > 1 else None
    verdict = "DESCRIPTIVE_SCORE_ONLY" if slope is not None else "INSUFFICIENT_DISTINCT_VISIT_DAYS"

    profile = LongitudinalDigitalTwinProfile(
        participant_id=participant_id,
        cohort_id=cohort_id,
        namespace="ADAM1:",
        sex=sex_str,
        baseline_age=base_age,
        total_observed_visits=len(visits),
        observation_span_days=span,
        static_clinical_diagnosis=diag_label,
        progression_conversion_observed=False,  # Verified 0 transitions!
        observed_visits=visits,
        longitudinal_trajectory_slope=slope,
        longitudinal_stability_verdict=verdict,
        governance_disclaimer=DISCLAIMER_TEXT,
    )

    result_dict = profile.to_dict()
    result_dict["clinical_matches"] = clinical_matches(df, participant_id)
    result_dict["inference_status"] = "SUBJECT_HELD_OUT_UNCALIBRATED"
    result_dict["uncertainty_status"] = "NOT_ESTIMATED"
    return result_dict


def clinical_matches(df: pd.DataFrame, participant_id: str, limit: int = 3):
    """Rank other subjects by mean range-scaled absolute differences at first visit."""
    features = ["age", "clinical_frailty_scale", "malnutrition_indicator_sco"]
    baseline = (df.sort_values(["day", "Sample ID"]).drop_duplicates("study_id")
                .set_index("study_id"))
    values = baseline[features].apply(pd.to_numeric, errors="coerce")
    ranges = values.max() - values.min()
    values = values.loc[:, ranges > 0].dropna()
    if participant_id not in values.index or values.shape[1] == 0:
        return []
    differences = (values.drop(index=participant_id) - values.loc[participant_id]).abs()
    scaled = differences.div(ranges[values.columns])
    scores = (1 - scaled.mean(axis=1)).sort_index().nlargest(limit)
    return [{"participant_id": str(subject), "sample_id": str(baseline.at[subject, "Sample ID"]),
             "similarity": float(score), "closest_features": scaled.loc[subject].nsmallest(2).index.tolist(),
             "recorded_label": int(baseline.at[subject, "Alzheimers"])}
            for subject, score in scores.items()]


def list_digital_twin_participants(cohort_id: str = "ADAM1_BASELINE") -> List[Dict[str, Any]]:
    """List participants available for Digital Twin tracking with in-memory caching."""
    if cohort_id != "ADAM1_BASELINE":
        return []

    if cohort_id in _TWIN_PARTICIPANTS_CACHE:
        return _TWIN_PARTICIPANTS_CACHE[cohort_id]

    try:
        df = load_dataset_df()
    except Exception:
        return []

    summary = []
    for sid, group in df.groupby("study_id"):
        ad_val = int(group["Alzheimers"].iloc[0])
        summary.append({
            "participant_id": sid,
            "cohort_id": "ADAM1_BASELINE",
            "namespace": "ADAM1:",
            "sample_count": len(group),
            "study_day_min": int(group["day"].min()),

            "study_day_max": int(group["day"].max()),
            "observation_span_days": int(group["day"].max() - group["day"].min()),
            "clinical_diagnosis": "Alzheimer's Disease" if ad_val == 1 else "Control (Non-AD)",
            "has_repeated_visits": len(group) > 1,
        })

    # Sort participants with most visits first
    summary.sort(key=lambda x: x["sample_count"], reverse=True)
    _TWIN_PARTICIPANTS_CACHE[cohort_id] = summary
    return summary

