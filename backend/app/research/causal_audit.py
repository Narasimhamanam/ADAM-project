"""Causal-ADAM v1. Isolated paired audit with in-memory out-of-fold models."""
import hashlib
import json
import platform
from importlib.metadata import version
from pathlib import Path

import numpy as np
import pandas as pd

from app.ingestion.pipeline import get_global_resources_dir
from app.ml import fitted
from app.ml.data_loader import DEFAULT_EXCLUDED_COLUMNS, load_dataset_df
from app.ml.diversity import get_taxa_columns
from app.ml.models import get_model_instance
from .causal_effects import estimate, holm
from .subject_conformal import (ALPHA, subject_folds, prediction_sets, summarize,
                                subject_maxima, conformal_threshold)

SOURCES = ("research/causal_audit.py", "research/causal_effects.py", "research/subject_conformal.py", "ml/models.py",
           "ml/diversity.py")
NOTICE = "Academic research only. No clinical diagnosis, intervention or onset forecast."


# Explicit released-schema names, independent of predictor order.
MEDICATIONS = ('abx6mo',
 'polypharm5',
 'PPI',
 'H2 Blocker',
 'Statins',
 'Atypical Antipsychotics',
 'cholinesterase inhibitors',
 'Calcium-channel blockers',
 'Dihydropyridine calcium-channel blockers',
 'Nonselective calcium-channel blockers',
 'Non-dihydropyridine calcium-channel blockers',
 'Beta blockers',
 'Nonselective beta blocker agents',
 'Beta-1 selective agents',
 'Beta-2 selective agents',
 'Beta-3 selective agents',
 'Beta-1 selective antagonist and Beta-3 agonist agents',
 'SSRIs',
 'Oral corticosteroids',
 'NSAIDs',
 'Thyroid replacement hormones',
 'Injectable Insulin Medication',
 'Oral Medications for Diabetes',
 'Alpha-glucosidase inhibitors',
 'Biguanides',
 'Dopamine agonist',
 'Dipeptidyl peptidase-4 DPP-4 inhibitors',
 'Glucagon-like peptide-1 receptor agonists GLP-1 receptor agonists',
 'Meglitinides',
 'Sodium-glucose transporter SGLT 2 inhibitors',
 'Sulfonylureas',
 'Thiazolidinediones',
 'Angiotensin 2 receptor blockers',
 'Anticoagulation',
 'Older Anticoags',
 'Blocks Specific Factors',
 'Antiplatelet Medications',
 'Diuretics',
 'Thiazide diuretics',
 'Loop diuretics',
 'Potassium-sparing diuretics',
 'Probiotics',
 'Lactobacillus acidophilus solo',
 'Lactobacillus acidophilus combo',
 'Lactobacillus rhamnosus gg',
 'Saccharomyces boulardii lyo',
 'Seizure Medications',
 'AMPA Receptor Antagonist',
 'Calcium Channel Modulators',
 'Carbonic Anhydrase Inhibitor',
 'Carboxamides',
 'GABA Analogs',
 'GABA Reuptake Inhibitors',
 'K-Channel Opener',
 'NMDA Receptor Blockers',
 'Succinimides',
 'Sulfamate-Substitute Monosaccharides',
 'Sulfonamides',
 'Valproic Acid',
 'Barbiturates',
 'Benzodiazepenes',
 'Chemotherapy Medication',
 'ACE Inhibitors',
 'Antihistamines',
 'Nerve pain medication and antidepressants',
 'Antidepressants',
 'Anti-inflammatory',
 'Immunosuppresive',
 'Vasodilators',
 'Dopamine Promoters',
 'Antiviral')


def registry(frame):
    names = [n for n in frame if n not in DEFAULT_EXCLUDED_COLUMNS]
    taxa = set(get_taxa_columns(frame))
    if len(taxa) != 940 or len({n.replace('_', ' ') for n in taxa}) != 940:
        raise ValueError("Taxonomy mismatch")
    meds = set(MEDICATIONS)
    if not meds.issubset(set(names)-taxa) or len(names)-len(taxa) != 104:
        raise ValueError("Unexpected clinical schema")
    return {n: "taxon" if n in taxa else "proxy" if n in meds else "core" for n in names}


def paired(x, y, subjects, groups):
    from xgboost import DMatrix
    benchmark, models, shap = {}, {}, {}
    folds = subject_folds(subjects)
    for label in ("raw", "excluded"):
        cols = np.array([i for i, k in enumerate(groups.values()) if label == "raw" or k != "proxy"])
        data = x[:, cols]
        prob = np.zeros(len(y))
        sets = np.zeros((len(y), 2), bool)
        phi = np.zeros_like(x)
        thresholds = []
        models[label] = []
        for fold in folds:
            fit, cal, test = fold.fit, fold.calibration, fold.test
            weight = (y[fit] == 0).sum()/y[fit].sum()
            model = get_model_instance("xgboost", seed=42, scale_pos_weight=float(weight))
            model.fit(data[fit], y[fit])
            pc = model.predict_proba(data[cal])[:, 1]
            scores = np.where(y[cal], 1-pc, pc)
            q = conformal_threshold(subject_maxima(scores, subjects[cal]), ALPHA)
            thresholds.append(float(q))
            prob[test] = model.predict_proba(data[test])[:, 1]
            sets[test] = prediction_sets(prob[test], q)
            phi[np.ix_(test, cols)] = model.get_booster().predict(
                DMatrix(data[test], nthread=1), pred_contribs=True)[:, :-1]
            models[label].append((model, cols))
        benchmark[label] = dict(summarize(y, prob, sets, subjects), thresholds=thresholds,
                                predictors=len(cols))
        shap[label] = phi
    return benchmark, models, shap, folds


class Audit:
    """Fits every model when created. `Audit(saved)` restores a stored fit instead."""

    def __init__(self, saved=None):
        root = Path(get_global_resources_dir())
        frame = load_dataset_df(force_reload=True)
        meta = frame[["study_id", "Sample ID", "Alzheimers"]]
        if (meta.isna().any().any() or meta["Sample ID"].duplicated().any()
                or not meta.Alzheimers.isin([0, 1]).all() or len(frame) != 335
                or frame.study_id.nunique() != 102 or frame.groupby("study_id").Alzheimers.nunique().max() != 1):
            raise ValueError("Unexpected cohort")
        self.groups = registry(frame)
        self.names = list(self.groups)
        self.ids = frame["Sample ID"].astype(str).tolist()
        predictors = frame[self.names].apply(pd.to_numeric).fillna(0)
        self.x = predictors.to_numpy(float)
        if not np.isfinite(self.x).all():
            raise ValueError("Invalid predictors")
        self.taxa = np.array([g == "taxon" for g in self.groups.values()])
        subjects = frame.study_id.to_numpy()
        if saved:
            self._restore(saved, subjects)
            return
        bench, self.models, self.shap, self.folds = paired(
            self.x, frame.Alzheimers.to_numpy(int), subjects, self.groups)
        index = predictors.join(meta).sort_values(["day", "Sample ID"]).drop_duplicates("study_id")
        rank = np.abs(self.shap["raw"][index.index]).mean(axis=0)
        effects = []
        for kind, limit in (("taxon", 8), ("core", 5), ("proxy", 6)):
            ranked = [i for i in np.argsort(-rank, kind="stable")
                      if self.groups[self.names[i]] == kind and rank[i] > 0]
            for i in ranked[:limit]:
                effects.append(dict(estimate(index, self.names[i], kind), mean_abs_shap=float(rank[i])))
        self.effects = holm(effects)
        self.report = dict(
            fold_sizes=[{key: len(np.unique(subjects[mask])) for key, mask in
                         (("fit", f.fit), ("calibration", f.calibration), ("test", f.test))}
                        for f in self.folds],
            propensity_clip=[.05, .95], nuisance="Logistic ridge, C=0.25, training-standardized",
            version="causal-v2", disclaimer=NOTICE, seed=42, alpha=ALPHA,
            dataset_sha256=hashlib.sha256((root/"clinical_microbiome_df.csv").read_bytes()).hexdigest(),
            taxonomy_sha256=hashlib.sha256((root/"clade_species_df.csv").read_bytes()).hexdigest(),
            software=dict(python=platform.python_version(), **{p: version(p) for p in
                          ("numpy", "pandas", "xgboost", "scikit-learn")}),
            subjects=len(index), samples=len(frame), sample_ids=self.ids, registry=self.groups,
            benchmark=bench, effects=effects,
            method="First visit, above median vs remainder (binary: 1 vs 0), cross-fit AIPW. "
                   "Exploratory risk differences, nominal Wald intervals after selection. "
                   "Holm-adjusted p-values cover the displayed contrasts only, not the selection step. "
                   "E-values use adjusted risk ratios. Proxy exclusion does not identify causality.")

    def _restore(self, saved, subjects):
        self.report = json.loads(str(saved["report"]))
        self.effects = self.report["effects"]
        self.folds = subject_folds(subjects)
        self.shap = {name: saved[f"shap_{name}"] for name in ("raw", "excluded")}
        self.models = {name: [(fitted.unpack(saved[f"{name}_{k}"]), saved[f"columns_{name}"])
                              for k in range(len(self.folds))] for name in ("raw", "excluded")}

    def locate(self, sample_id):
        if sample_id not in self.ids:
            raise KeyError(sample_id)
        i = self.ids.index(sample_id)
        return i, next(k for k, fold in enumerate(self.folds) if fold.test[i])

    def sample(self, sample_id):
        i, k = self.locate(sample_id)
        rows = []
        for effect in self.effects:
            j = self.names.index(effect["feature"])
            training = self.x[self.folds[k].fit, j]
            rows.append(dict(effect, value=float(self.x[i, j]), low=float(training.min()),
                             high=float(training.max()), discrete=bool(np.all(training == np.floor(training))),
                             raw_shap=float(self.shap["raw"][i, j]),
                             excluded_shap=None if effect["group"] == "proxy" else float(self.shap["excluded"][i, j])))
        return dict(disclaimer=NOTICE, sample_id=sample_id, fold=k, rows=rows,
                    units="TreeSHAP in log odds. ATE is a cohort contrast, never a personal effect.")

    def simulate(self, sample_id, feature, value):
        i, k = self.locate(sample_id)
        if feature not in self.groups or not np.isfinite(value):
            raise ValueError("Unknown feature or non-finite value")
        j = self.names.index(feature)
        support = self.x[self.folds[k].fit, j]
        if not support.min() <= value <= support.max() or (
                np.all(support == np.floor(support)) and value not in support):
            raise ValueError("Outside fitting-fold support")
        pair = np.stack([self.x[i], self.x[i]])
        if self.taxa[j]:
            other = self.taxa.copy()
            other[j] = False
            total = pair[0, self.taxa].sum()
            if total < value or pair[0, other].sum() <= 0:
                raise ValueError("Invalid microbial composition")
            pair[1, other] *= (total-value)/pair[0, other].sum()
        pair[1, j] = value
        result = {}
        for name, fitted in self.models.items():
            model, cols = fitted[k]
            a, b = model.predict_proba(pair[:, cols])[:, 1].astype(float)
            result[name] = dict(before=float(a), after=float(b), shift=float(b-a))
        return dict(disclaimer=NOTICE, sample_id=sample_id, feature=feature, value=value,
                    fold=k, predictions=result, calibrated=False, interval=None,
                    uncertainty="Hypothetical inputs have no conformal guarantee. Model shifts only.")


def store():
    audit = Audit()
    arrays = {f"shap_{name}": values for name, values in audit.shap.items()}
    for name, fits in audit.models.items():
        arrays[f"columns_{name}"] = fits[0][1]
        arrays.update({f"{name}_{k}": fitted.pack(model) for k, (model, _) in enumerate(fits)})
    return fitted.save("causal", fitted.source_key(*SOURCES), report=np.array(json.dumps(audit.report)), **arrays)


def load_audit():
    """The stored audit when it matches the current data and code, else a fresh fit."""
    return Audit(fitted.load("causal", fitted.source_key(*SOURCES)))
