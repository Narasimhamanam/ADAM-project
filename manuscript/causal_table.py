"""Generate the optional table from a completed audit only."""
import hashlib
import json
from pathlib import Path


def generate(root: Path):
    backend = root.parent / "backend"
    audit = json.loads((backend/"causal-audit.json").read_text())
    source = backend/"data/global_resources/clinical_microbiome_df.csv"
    if (audit["version"] != "causal-v1" or audit["seed"] != 42 or audit["alpha"] != .1
            or audit["dataset_sha256"] != hashlib.sha256(source.read_bytes()).hexdigest()):
        raise ValueError("Expected matched v1 cohort and settings")
    lines = [r"\begin{table}", r"\caption{Causal-ADAM. Academic research only, no clinical diagnosis. "
             r"Paired five-fold evaluation, seed 42, $\alpha=0.10$. Coverage requires all visits "
             r"per subject. Other rates are visit-level. Proxy exclusion does not establish causation.}",
             r"\centering\small\begin{tabular}{lrrrrr}\toprule",
             r"Model & F1 & AUROC & Coverage & Singleton & Error if singleton \\ \midrule"]
    for key, label in [("raw", "Raw"), ("excluded", "Proxy-excluded")]:
        row = audit["benchmark"][key]
        cells = [row[k] for k in ("f1", "roc_auc", "subject_simultaneous_coverage",
                                 "singleton_rate", "singleton_error_rate")]
        lines.append(label + " & " + " & ".join("--" if x is None else f"{x:.4f}" for x in cells) + r" \\")
    lines.append(r"\bottomrule\end{tabular}\end{table}")
    temp = root/"causal.tex.tmp"
    temp.write_text("\n".join(lines)+"\n")
    temp.replace(root/"causal.tex")
