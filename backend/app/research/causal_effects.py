"""Exploratory binary contrasts on one index visit per participant."""
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .subject_conformal import subject_folds

ADJUST = ["age_cat", "male", "hopsn", "clinical_frailty_scale",
          "malnutrition_indicator_sco"]


def predict(x, y, test):
    # Logistic ridge, with scaling fitted exclusively inside this training arm.
    model = make_pipeline(StandardScaler(), LogisticRegression(
        C=.25, solver="liblinear", random_state=42, max_iter=500))
    return model.fit(x, y).predict_proba(test)[:, 1]


def summarize_scores(a, b):
    diff = a - b
    mean = float(diff.mean())
    half = float(1.96 * diff.std(ddof=1) / np.sqrt(len(diff)))
    result = dict(n=len(diff), ate=mean, ci=[mean-half, mean+half],
                  risks=[float(b.mean()), float(a.mean())], e_value=None)
    if all(0 < p <= 1 for p in result["risks"]):
        ratio = max(result["risks"]) / min(result["risks"])
        result["e_value"] = float(ratio + np.sqrt(ratio * (ratio-1)))
    return result


def estimate(frame, name, kind):
    values = frame[name].to_numpy(float)
    threshold = 0 if np.isin(values, [0, 1]).all() else float(np.median(values))
    t = (values > threshold).astype(int)
    y = frame.Alzheimers.to_numpy(int)
    covariates = [c for c in ADJUST if c != name]
    x = frame[covariates].to_numpy(float)
    result = dict(feature=name, group=kind, above=threshold, adjusted_for=covariates,
                  exposed=int(t.sum()), tag="Insufficient overlap")
    if min(t.sum(), len(t)-t.sum()) < 10:
        return result
    propensity = np.empty(len(y))
    scores = np.empty((2, len(y)))
    for fold in subject_folds(frame.study_id.to_numpy()):
        test = fold.test
        train = ~test
        if np.unique(t[train]).size < 2:
            return result
        propensity[test] = predict(x[train], t[train], x[test])
        p = propensity[test].clip(.05, .95)
        for arm in (0, 1):
            fit = train & (t == arm)
            if len(np.unique(y[fit])) < 2:
                return result
            mu = predict(x[fit], y[fit], x[test])
            scores[arm, test] = mu + (t[test] == arm)*(y[test]-mu)/(p if arm else 1-p)
    result.update(summarize_scores(scores[1], scores[0]))
    result["clipped"] = int(((propensity < .05) | (propensity > .95)).sum())
    result["crude"] = float(y[t == 1].mean()-y[t == 0].mean())
    result["subgroups"] = {}
    for sex in (0, 1):
        mask = frame.male.to_numpy() == sex
        if name != "male" and min(np.bincount(t[mask], minlength=2)) >= 5:
            result["subgroups"][f"male={sex}"] = summarize_scores(scores[1, mask], scores[0, mask])
    lo, hi = result["ci"]
    if kind == "proxy":
        result["tag"] = "Proxy-Driven"
    elif result["clipped"] > .1*len(t) or result["e_value"] is None:
        result["tag"] = "Insufficient overlap"
    elif result["ate"]*result["crude"] <= 0 or abs(result["ate"]) < .75*abs(result["crude"]):
        result["tag"] = "Confounder-Attenuated"
    elif lo*hi > 0:
        result["tag"] = "Deconfounded-Robust"
    else:
        result["tag"] = "Inconclusive"
    return result
