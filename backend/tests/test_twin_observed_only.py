"""Twin output cannot turn retrospective estimates into patient warnings."""
import pandas as pd

from app.research import digital_twin


def test_twin_does_not_impute_unobserved_measurements_or_forecast(monkeypatch):
    data = pd.DataFrame([
        {"study_id": "demo", "Sample ID": "v2", "day": 4, "Date Sample": None,
         "Alzheimers": 0, "male": 1, "age": 72, "clinical_frailty_scale": 2,
         "malnutrition_indicator_sco": 10, "PPI": 0, "abx6mo": 1,
         "Faecalibacterium prausnitzii": 0.0, "Bacteroides fragilis": 0.1},
        {"study_id": "demo", "Sample ID": "v1", "day": 0, "Date Sample": None,
         "Alzheimers": 0, "male": 1, "age": 72, "PPI": 3,
         "Faecalibacterium prausnitzii": None, "Bacteroides fragilis": 0.0},
    ])
    monkeypatch.setattr(digital_twin, "load_dataset_df", lambda: data)
    monkeypatch.setattr(digital_twin, "get_taxa_columns", lambda _data: [
        "Faecalibacterium prausnitzii", "Bacteroides fragilis"
    ])
    monkeypatch.setattr(digital_twin, "subject_held_out_predictions", lambda _data: {"v1": 0.0, "v2": 0.9})
    result = digital_twin.build_participant_digital_twin("ADAM1_BASELINE", "demo")
    assert result["forecast_status"] == "NOT_VALIDATED"
    assert result["clinical_warning_status"] == "NOT_AVAILABLE"
    assert result["longitudinal_stability_verdict"] == "DESCRIPTIVE_SCORE_ONLY"
    first, second = result["observed_visits"]
    assert first["sample_id"] == "v1"
    assert first["estimated_ad_risk_probability"] == 0.0
    assert first["clinical_frailty_scale"] is None
    assert first["shannon_alpha_diversity"] is None
    assert first["dysbiosis_risk_ratio"] is None
    assert first["ppi_medication"] is None
    assert second["ppi_medication"] is False
    assert second["antibiotics_prior_6mo"] is True
    for visit in (first, second):
        assert visit["risk_tier"] is None
        assert visit["prediction_interval_95"] is None
        assert visit["abstention_flag"] is True

    data["day"] = 0
    same_day = digital_twin.build_participant_digital_twin("ADAM1_BASELINE", "demo")
    assert same_day["longitudinal_trajectory_slope"] is None
    assert same_day["longitudinal_stability_verdict"] == "INSUFFICIENT_DISTINCT_VISIT_DAYS"
