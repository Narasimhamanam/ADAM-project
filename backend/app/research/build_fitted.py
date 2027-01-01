"""Rebuild the stored fits after the data or training code changes: python -m app.research.build_fitted"""
from app.ml import performance, subject_predictions
from app.ml.data_loader import load_dataset_df
from app.research import causal_audit


def main():
    print(subject_predictions.store(load_dataset_df()))
    print(causal_audit.store())
    for protocol in ("full_cohort", "paper_reconstructed"):
        print(performance.store(protocol))


if __name__ == "__main__":
    main()
