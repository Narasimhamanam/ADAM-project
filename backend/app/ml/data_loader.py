"""
ML Data Loader & Subject-Level Stratified Splitting
===================================================
Provides robust, reproducible data preparation for model training and inference.
Implements grouped subject-level train/test splitting on `study_id` (102 subjects)
to strictly eliminate longitudinal subject leakage.
"""
from __future__ import annotations

import os
import threading
from typing import List, Dict, Any, Optional

import numpy as np
import pandas as pd

from app.core.logging import get_logger
from app.ingestion.pipeline import get_global_resources_dir

logger = get_logger(__name__)

# Excluded metadata columns
DEFAULT_EXCLUDED_COLUMNS = [
    "Sample ID",
    "study_id",
    "Alzheimers",
    "Date Sample",
    "age",
    "Dementia Other",
]


_CACHED_DF: Optional[pd.DataFrame] = None
_DATA_LOCK = threading.RLock()


def load_dataset_df(filepath: Optional[str] = None, force_reload: bool = False) -> pd.DataFrame:
    """
    Load the primary clinical microbiome dataframe with thread-safe singleton caching.
    Avoids re-parsing 1,044 columns on every HTTP request to prevent memory spikes.
    """
    global _CACHED_DF
    if filepath is None and _CACHED_DF is not None and not force_reload:
        return _CACHED_DF

    if filepath is None:
        global_res = get_global_resources_dir()
        filepath = os.path.join(global_res, "clinical_microbiome_df.csv")

    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Primary dataset not found at {filepath}")

    with _DATA_LOCK:
        is_default = filepath == os.path.join(get_global_resources_dir(), "clinical_microbiome_df.csv")
        if is_default and _CACHED_DF is not None and not force_reload:
            return _CACHED_DF
        df = pd.read_csv(filepath)
        if is_default:
            _CACHED_DF = df
        return df


def load_summary_subjects_df() -> pd.DataFrame:
    """
    Lightweight accessor extracting only core subject summary columns
    (5 columns instead of 1,044) to keep memory usage minimal.
    """
    df = load_dataset_df()
    summary_cols = ["study_id", "Sample ID", "day", "Date Sample", "Alzheimers"]
    available_cols = [c for c in summary_cols if c in df.columns]
    return df[available_cols]



def preprocess_and_split(
    df: pd.DataFrame,
    test_size: float = 0.25,
    seed: int = 42,
    excluded_columns: Optional[List[str]] = None,
    protocol: str = "full_cohort",
) -> Dict[str, Any]:
    """
    Perform subject-level stratified train/test split on `study_id`.
    
    1. Aggregates diagnosis label per subject (`study_id`).
    2. Splits subjects with stratification on Alzheimer's status.
    3. Partitions all longitudinal sample rows accordingly.
    4. If protocol == 'paper_reconstructed', balances test cohort to 15 AD+ and 15 Controls
       (matching Cell 13 of original ADAM research notebooks).
    5. Validates 0 subject overlap between train and test splits.
    """
    from sklearn.model_selection import train_test_split
    from sklearn.utils.class_weight import compute_class_weight
    if excluded_columns is None:
        excluded_columns = DEFAULT_EXCLUDED_COLUMNS

    if protocol not in {"full_cohort", "paper_reconstructed"}:
        raise ValueError("Unknown evaluation protocol")
    required = {"Sample ID", "study_id", "Alzheimers"}
    if not required.issubset(df.columns) or df[list(required)].isna().any().any():
        raise ValueError("Non-missing sample IDs, subject IDs and binary labels are required")
    if df["Sample ID"].duplicated().any() or not df["Alzheimers"].isin([0, 1]).all():
        raise ValueError("Sample IDs must be unique and labels must be binary")
    if df.groupby("study_id")["Alzheimers"].nunique().gt(1).any():
        raise ValueError("Static-label protocol does not support changing subject diagnoses")
    excluded_columns = set(excluded_columns) | required | {"Date Sample"}
    df_clean = df.copy()

    # Identify subject-level diagnosis
    study_labels = df_clean.groupby("study_id")["Alzheimers"].max().reset_index()

    train_study_ids, test_study_ids = train_test_split(
        study_labels["study_id"],
        test_size=test_size,
        stratify=study_labels["Alzheimers"],
        random_state=seed,
    )

    train_mask = df_clean["study_id"].isin(train_study_ids)
    test_mask = df_clean["study_id"].isin(test_study_ids)

    train_data = df_clean[train_mask].copy().reset_index(drop=True)
    test_data = df_clean[test_mask].copy().reset_index(drop=True)

    # Sanity check: zero subject overlap
    overlap = set(train_data["study_id"]).intersection(set(test_data["study_id"]))
    if overlap:
        raise ValueError(f"Subject leakage detected! Overlapping study_ids: {overlap}")

    # If protocol is paper_reconstructed, balance test set to 15 AD+ and 15 Controls
    if protocol == "paper_reconstructed":
        pos_df = test_data[test_data["Alzheimers"] == 1]
        neg_df = test_data[test_data["Alzheimers"] == 0]
        n_pos = min(15, len(pos_df))
        n_neg = min(15, len(neg_df))
        pos_sample = pos_df.sample(n=n_pos, random_state=seed)
        neg_sample = neg_df.sample(n=n_neg, random_state=seed)
        test_data = pd.concat([pos_sample, neg_sample], axis=0).sample(frac=1.0, random_state=seed).reset_index(drop=True)


    # Determine feature columns (numerical only, non-excluded)
    feature_columns = [col for col in df_clean.columns if col not in excluded_columns]

    # Cast feature columns to float64
    for col in feature_columns:
        train_data[col] = pd.to_numeric(train_data[col], errors="coerce").fillna(0.0).astype(np.float64)
        test_data[col] = pd.to_numeric(test_data[col], errors="coerce").fillna(0.0).astype(np.float64)

    X_train = train_data[feature_columns].values
    y_train = train_data["Alzheimers"].values.astype(int)

    X_test = test_data[feature_columns].values
    y_test = test_data["Alzheimers"].values.astype(int)

    # Compute scale_pos_weight
    classes = np.unique(y_train)
    weights = compute_class_weight("balanced", classes=classes, y=y_train)
    scale_pos_weight = float(weights[1] / weights[0]) if len(weights) > 1 else 1.0

    return {
        "X_train": X_train,
        "y_train": y_train,
        "X_test": X_test,
        "y_test": y_test,
        "train_df": train_data,
        "test_df": test_data,
        "train_sample_ids": train_data["Sample ID"].tolist(),
        "test_sample_ids": test_data["Sample ID"].tolist(),
        "feature_columns": feature_columns,
        "scale_pos_weight": scale_pos_weight,
        "train_subjects_count": len(train_study_ids),
        "test_subjects_count": len(test_study_ids),
        "seed": seed,
        "protocol": protocol,
    }


def split_validation_from_train(
    train_df: pd.DataFrame,
    val_size: float = 0.20,
    seed: int = 42,
    excluded_columns: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Partition train_df at subject-level into train_sub and val_sub for threshold tuning.
    Guarantees that test_df remains completely isolated.
    """
    from sklearn.model_selection import train_test_split
    if excluded_columns is None:
        excluded_columns = DEFAULT_EXCLUDED_COLUMNS

    study_labels = train_df.groupby("study_id")["Alzheimers"].max().reset_index()
    tr_ids, val_ids = train_test_split(
        study_labels["study_id"],
        test_size=val_size,
        stratify=study_labels["Alzheimers"],
        random_state=seed,
    )

    tr_data = train_df[train_df["study_id"].isin(tr_ids)].copy().reset_index(drop=True)
    val_data = train_df[train_df["study_id"].isin(val_ids)].copy().reset_index(drop=True)

    feature_columns = [col for col in train_df.columns if col not in excluded_columns]
    return {
        "X_train": tr_data[feature_columns].values,
        "y_train": tr_data["Alzheimers"].values.astype(int),
        "X_val": val_data[feature_columns].values,
        "y_val": val_data["Alzheimers"].values.astype(int),
        "feature_columns": feature_columns,
        "val_sample_ids": val_data["Sample ID"].tolist(),
    }

