"""Versioned results of slow fits, so a small server does not train models inside a request.

Each file records a hash of the data and source code that produced it. If either has changed the file is
ignored and the caller fits again. Rebuild with: python -m app.research.build_fitted
"""
from __future__ import annotations

import hashlib
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.core.logging import get_logger
from app.ingestion.pipeline import get_global_resources_dir

logger = get_logger(__name__)
APP = Path(__file__).resolve().parents[1]
FOLDER = APP / "research" / "artifacts" / "fitted"


@lru_cache(maxsize=None)
def source_key(*sources: str) -> str:
    """Hash both data files and the named source files, ignoring line-ending differences."""
    data = Path(get_global_resources_dir())
    digest = hashlib.sha256()
    for path in [data / "clinical_microbiome_df.csv", data / "clade_species_df.csv", *(APP / s for s in sources)]:
        digest.update(hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).digest())
    return digest.hexdigest()


def load(name: str, key: str):
    """Stored arrays, or None when they are missing, unreadable or out of date."""
    try:
        with np.load(FOLDER / f"{name}.npz", allow_pickle=False) as saved:
            if str(saved["key"]) == key:
                return {k: saved[k] for k in saved.files if k != "key"}
        logger.warning("Stored fit is out of date; fitting again", name=name)
    except (OSError, ValueError, KeyError) as exc:
        logger.warning("Stored fit unavailable; fitting", name=name, error=type(exc).__name__)
    return None


def save(name: str, key: str, **arrays) -> Path:
    FOLDER.mkdir(parents=True, exist_ok=True)
    path = FOLDER / f"{name}.npz"
    np.savez_compressed(path, key=np.array(key), **arrays)
    return path


def pack(model) -> np.ndarray:
    return np.frombuffer(bytes(model.get_booster().save_raw("ubj")), dtype=np.uint8)


def unpack(raw: np.ndarray):
    from xgboost import XGBClassifier
    model = XGBClassifier(n_jobs=1)
    model.load_model(bytearray(raw.tobytes()))
    return model
