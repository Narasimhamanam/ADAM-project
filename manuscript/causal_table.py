"""Generate the optional table from a completed audit only."""
import hashlib
import json
from pathlib import Path


def generate(root: Path):
    backend = root.parent / "backend"
    audit = json.loads((backend/"causal-audit.json").read_text())
    source = backend/"data/global_resources/clinical_microbiome_df.csv"
    if (audit["version"] != "causal-v2" or audit["seed"] != 42 or audit["alpha"] != .1
            or audit["dataset_sha256"] != hashlib.sha256(source.read_bytes()).hexdigest()):
        raise ValueError("Expected matched v2 cohort and settings")
    lines = [r"\begin{table}", r"\caption{Medication-proxy exclusion. "
             r"Paired five-fold evaluation, seed 42, $\alpha=0.10$. Coverage requires all visits "
             r"per subject. Other rates are visit-level. Proxy exclusion does not establish causation.}\label{tab:proxy}",
             r"\centering\small\begin{tabular}{lrrrrr}\toprule",
             r"Model & F1 & AUROC & Coverage & Singleton & Error if singleton \\ \midrule"]
    for key, label in [("raw", "Raw"), ("excluded", "Proxy-excluded")]:
        row = audit["benchmark"][key]
        cells = [row[k] for k in ("f1", "roc_auc", "subject_simultaneous_coverage",
                                 "singleton_rate", "singleton_error_rate")]
        lines.append(label + " & " + " & ".join("--" if x is None else f"{x:.4f}" for x in cells) + r" \\")
    lines.append(r"\bottomrule\end{tabular}\end{table}")
    tested = [e for e in audit["effects"] if e.get("p_holm") is not None]
    lines += [r"\begin{table}", r"\caption{Exploratory adjusted risk differences for the features selected by "
              r"held-out attribution. Intervals are nominal. Holm $p$ covers the displayed contrasts only, "
              r"not the selection step.}\label{tab:effects}",
              r"\centering\small\begin{tabular}{llrrrr}\toprule",
              r"Feature & Group & $\hat\Delta$ & Nominal 95\% CI & $p$ & Holm $p$ \\ \midrule"]
    names = {"taxon": "species", "core": "clinical", "proxy": "medication"}
    for e in tested:
        lines.append(f"{e['feature'].replace('_', ' ')} & {names[e['group']]} & {e['ate']:.3f} & "
                     f"[{e['ci'][0]:.3f}, {e['ci'][1]:.3f}] & {e['p_value']:.4f} & {e['p_holm']:.3f}" + r" \\")
    lines.append(r"\bottomrule\end{tabular}\end{table}")
    nominal = [e for e in tested if e["p_value"] < .05]
    kept = [e for e in tested if e["p_holm"] < .05]
    species = [e for e in kept if e["group"] == "taxon"]
    raw, excluded = audit["benchmark"]["raw"], audit["benchmark"]["excluded"]
    lines.append(f"Removing {raw['predictors'] - excluded['predictors']} medication fields changed visit-level AUROC from "
                 f"{raw['roc_auc']:.3f} to {excluded['roc_auc']:.3f} (Table~\\ref{{tab:proxy}}). "
                 "This is one paired experiment without an interval for the difference. "
                 f"Of {len(tested)} adjusted contrasts, {len(nominal)} had nominal $p<0.05$ and {len(kept)} "
                 f"had Holm-adjusted $p<0.05$ ({', '.join(e['feature'] for e in kept) or 'none'}). "
                 f"The number of species among them was {len(species)} (Table~\\ref{{tab:effects}}).")
    temp = root/"causal.tex.tmp"
    temp.write_text("\n".join(lines)+"\n")
    temp.replace(root/"causal.tex")
