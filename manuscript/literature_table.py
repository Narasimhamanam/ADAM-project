"""Generate the literature sections from recorded artifacts only."""
import json
from pathlib import Path


def generate(root: Path):
    artifacts = root.parent / "backend/app/research/artifacts"
    corpus = json.loads((artifacts / "literature_corpus.json").read_text())
    search = json.loads((artifacts / "literature_retrieval.json").read_text())
    study = json.loads((artifacts / "literature_concordance.json").read_text())
    review = json.loads((artifacts / "literature_concordance_review.json").read_text())
    if not corpus["version"] == search["version"] == study["corpus"]["version"] or search["split"] != "test":
        raise ValueError("Artifacts describe different corpora or the wrong split")
    checked = {(r["pmid"], r["genus"], r["direction"]) for r in review["votes"]}
    if checked != {(v["pmid"], v["genus"], v["direction"]) for v in study["evidence"]}:
        raise ValueError("The extraction review does not cover the recorded votes")
    topics = "; ".join(f"{name.replace(chr(39), chr(39))} {count:,}" for name, count in corpus["topic_counts"].items())
    out = [f"The corpus holds {corpus['records']:,} PubMed records with abstracts entered by {corpus['cutoff']} "
           f"(topic matches, overlapping: {topics}). {corpus['excluded_retracted']:,} retracted articles or notices were excluded. "
           "It was harvested for this study and is not the ADAM-1 archive of 76,751 publications.", "",
           r"\begin{table}", r"\caption{Known-item retrieval over " + f"{search['documents']:,} abstracts, "
           f"{search['questions']} author-written title questions, titles hidden. "
           r"Brackets: question-level bootstrap 95\% intervals.}\label{tab:retrieval}",
           r"\centering\small\begin{tabular}{lrrrr}\toprule",
           r"Method & Recall@1 & Recall@10 & Recall@20 & MRR@20 \\ \midrule"]
    for key, label in (("strict", "All words required"), ("relaxed", "Concepts and synonyms"),
                       ("aira", "Concepts, synonyms, sentence evidence")):
        r = search[key]
        lo, hi = r["recall_at_10_ci95"]
        out.append(f"{label} & {r['recall_at_1']:.3f} & {r['recall_at_10']:.3f} [{lo:.3f}, {hi:.3f}] & "
                   f"{r['recall_at_20']:.3f} & {r['mrr_at_20']:.3f}" + r" \\")
    out += [r"\bottomrule\end{tabular}\end{table}", "",
            r"\begin{table}", r"\caption{Published direction in disease and participant-level direction in this cohort, for genera "
            f"with at least {study['min_papers']} papers. Rank-biserial correlation is positive when abundance is higher in "
            r"Alzheimer's disease; $p$ is nominal (Mann--Whitney).}\label{tab:concordance}",
            r"\centering\small\begin{tabular}{lrrrrl}\toprule",
            r"Genus & Higher & Lower & Rank-biserial & $p$ & Same direction \\ \midrule"]
    for r in study["genera"]:
        same = {True: "yes", False: "no", None: "no majority"}[r["agreement"]]
        out.append(rf"\textit{{{r['genus']}}} & {r['higher']} & {r['lower']} & {r['rank_biserial']:.3f} & "
                   f"{r['p_value']:.3f} & {same}" + r" \\")
    s = study["summary"]
    lo, hi = s["agreement_ci95"]
    sens = study["sensitivity_min_papers"]
    out += [r"\bottomrule\end{tabular}\end{table}", "",
            f"Of {study['eligible_papers']} eligible abstracts, {study['papers_with_direction']} stated a usable direction, giving "
            f"{study['votes']} paper--genus votes. The cohort matched the majority published direction for {s['agree']} of "
            f"{s['genera_with_direction']} genera (Wilson 95\\% interval {lo:.2f}--{hi:.2f}; exact binomial $p={s['p_value']:.2f}$ "
            f"against one half; Table~\\ref{{tab:concordance}}). Papers contradicted each other for "
            f"{s['genera_with_conflicting_papers']} of {s['genera_compared']} genera. Requiring two papers gave "
            f"{sens['2']['agree']} of {sens['2']['genera_with_direction']}; requiring five gave "
            f"{sens['5']['agree']} of {sens['5']['genera_with_direction']}. "
            f"In a check of every vote against its abstract, {review['correct']} of {review['checked']} were judged correct. "
            "The rules had been corrected on these same abstracts, so this does not estimate accuracy on new text."]
    (root / "literature.tex").write_text("\n".join(out) + "\n")
