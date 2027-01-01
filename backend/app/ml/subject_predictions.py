"""Out-of-fold predictions for retrospective displays, never fitted on the subject."""
from __future__ import annotations

import hashlib
import threading
from dataclasses import dataclass

import numpy as np
import pandas as pd

from app.ml import fitted
from app.ml.data_loader import DEFAULT_EXCLUDED_COLUMNS
from app.ml.models import get_model_instance

_LOCK = threading.Lock()
_CACHE = {}
SOURCES = ("ml/subject_predictions.py", "ml/models.py")


@dataclass(frozen=True)
class HeldOut:
    """One model per subject fold. `fold` names the model that never saw a sample's subject."""
    probabilities: dict[str, float]
    fold: dict[str, int]
    models: list
    features: list[str]


def fit_held_out(df: pd.DataFrame) -> HeldOut:
    subjects = np.array(sorted(df['study_id'].unique()))
    if len(subjects) < 5:
        raise ValueError('At least five subjects are required for held-out predictions')
    np.random.default_rng(42).shuffle(subjects)
    features = [c for c in df.columns if c not in DEFAULT_EXCLUDED_COLUMNS]
    X = df[features].apply(pd.to_numeric, errors='coerce').fillna(0).to_numpy(dtype=float)
    y = df['Alzheimers'].to_numpy(dtype=int)
    probabilities, folds, models = np.empty(len(df)), np.empty(len(df), dtype=int), []
    for k, held_out in enumerate(np.array_split(subjects, 5)):
        test = df['study_id'].isin(held_out).to_numpy()
        train = ~test
        if len(np.unique(y[train])) != 2:
            raise ValueError('Every training fold must contain both classes')
        model = get_model_instance('xgboost', seed=42, scale_pos_weight=float((y[train] == 0).sum() / (y[train] == 1).sum()))
        model.fit(X[train], y[train])
        probabilities[test] = model.predict_proba(X[test])[:, 1]
        folds[test] = k
        models.append(model)
    ids = df['Sample ID'].tolist()
    return HeldOut(dict(zip(ids, probabilities.tolist())), dict(zip(ids, folds.tolist())), models, features)


def _fingerprint(df: pd.DataFrame) -> str:
    return hashlib.sha256(pd.util.hash_pandas_object(df, index=True).values.tobytes()).hexdigest()


def store(df: pd.DataFrame):
    held = fit_held_out(df)
    ids = list(held.probabilities)
    return fitted.save('held_out', fitted.source_key(*SOURCES), frame=np.array(_fingerprint(df)), ids=np.array(ids, dtype=str),
                       probabilities=np.array([held.probabilities[i] for i in ids]),
                       folds=np.array([held.fold[i] for i in ids]), features=np.array(held.features, dtype=str),
                       **{f'model_{k}': fitted.pack(m) for k, m in enumerate(held.models)})


def subject_held_out(df: pd.DataFrame) -> HeldOut:
    """Five deterministic subject folds. These probabilities are not calibrated."""
    fingerprint = _fingerprint(df)
    with _LOCK:
        if fingerprint not in _CACHE:
            saved = fitted.load('held_out', fitted.source_key(*SOURCES))
            if saved and str(saved['frame']) == fingerprint:
                ids = saved['ids'].tolist()
                result = HeldOut(dict(zip(ids, saved['probabilities'].tolist())), dict(zip(ids, saved['folds'].tolist())),
                                 [fitted.unpack(saved[f'model_{k}']) for k in range(5)], saved['features'].tolist())
            else:
                result = fit_held_out(df)
            _CACHE.clear()  # Bound memory to one dataset version.
            _CACHE[fingerprint] = result
        return _CACHE[fingerprint]


def subject_held_out_predictions(df: pd.DataFrame) -> dict[str, float]:
    return dict(subject_held_out(df).probabilities)
