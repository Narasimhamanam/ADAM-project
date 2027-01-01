"""Compare published directions of gut genera in Alzheimer's disease with this cohort.

Rules read human primary-study abstracts and record whether each genus was reported higher or lower
in people with Alzheimer's disease or cognitive impairment. Each paper votes once per genus. The
cohort direction comes from one averaged abundance per participant. Nothing here is causal.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re


from app.ml.data_loader import load_dataset_df
from app.ml.diversity import get_taxa_columns
from app.rag import nlp

MIN_PAPERS = 3
UP = r"increas\w*|elevat\w*|enrich\w*|higher|greater (?=(?:relative )?(?:abundance|proportion|prevalence|level|number))|overrepresent\w*|over-represent\w*|more abundant|abundant(?! than) in"
DOWN = r"decreas\w*|reduc(?:ed|tion\w*)|deplet\w*|lower(?:ed)?|smaller|fewer|diminish\w*|underrepresent\w*|under-represent\w*|less abundant|declin\w*"
CUE = re.compile(rf"\b(?:(?P<up>{UP})|(?P<down>{DOWN}))\b", re.I)
DISEASE = re.compile(r"\b(?:alzheimer\w*|dementia|MCI|aMCI|mild cognitive impairment|cognitive(?:ly)? impair\w*)\b"
                     r"|(?<!\w)AD(?!\w)", re.I)
SPELLED_OUT = re.compile(r"\balzheimer|\bdementia\b|\bcognitive(?:ly)? impair", re.I)
# "AD" also abbreviates atopic dermatitis, affective disorder and others, so those papers are excluded.
OTHER_AD = re.compile(r"\b(?:atopic|dermatitis|eczema|affective disorders?|autis\w*|autoimmune|adenomas?|alcohol\w*|dogs?|"
                      r"canine|rabbits?)\b", re.I)
GUT = re.compile(r"\b(?:gut|intestinal|fa?ecal|stool|microbio\w*)\b", re.I)
OTHER_SITE = re.compile(r"\b(?:oral|saliva\w*|periodont\w*|nasal|tongue|subgingival|blood microbio\w*)\b", re.I)
ANIMAL = re.compile(r"\b(?:mice|mouse|murine|rats?|drosophila|zebrafish|5x?FAD|APP/PS1|transgenic|C57BL\S*|monkeys?|"
                    r"SAMP8|in vitro|elegans)\b", re.I)
SECONDARY = re.compile(r"\b(?:review|meta-analysis|comment|editorial|letter|protocol|news)\b", re.I)
MENDELIAN = re.compile(r"mendelian randomi[sz]ation|genome-wide|\bGWAS\b", re.I)
SKIP = re.compile(
    r"\b(?:risks?|treat\w*|supplement\w*|administ\w*|interven\w*|diet\w*|probiotic\w*|prebiotic\w*|transplant\w*|"
    r"therap\w*|exercise|ketogenic|\w*MMKD|AHAD|baseline|after (?!adjust|control|correct|accounting|FDR|multiple)|placebo|correlat\w*|no significant|not significant\w*|did not|were not|was not|no differ\w*|"
    r"we aimed|hypothes\w*|previous\w*|education|phages?|bacteriophages?|virus\w*|ratio|more abundant than|associated with (?:increased|decreased|higher|lower|better|worse|greater)|"
    r"(?:increased|decreased|declined) with)\b", re.I)
OTHER_GROUP = re.compile(r"\b(?:\w*T2DM?|diabet\w*|PD|parkinson\w*|DLB|lewy|depress\w*|stroke|sclerosis|ALS|HIV|NPS)\b", re.I)
CONTROL_SIDE = re.compile(
    rf"\b(?:{UP}|{DOWN})\b(?:(?!\b(?:compared|than|versus|vs|relative to|against)\b)[^;]){{0,90}}?\bin (?:the )?"
    r"(?:healthy|normal|controls?|HCs?|CN|NC|non-?dement\w*|cognitively (?:normal|unimpaired|healthy))\b"
    r"|\b(?:patients|subjects|individuals|participants|those) without\b[^;]{0,40}\b(?:had|showed|exhibited)\b",
    re.I)
CLAUSE = re.compile(r";|\bwhereas\b|\bwhile\b|\bbut\b|\bhowever\b|\balthough\b|\bin contrast\b|\bconversely\b|"
                    r"\bon the other hand\b|,\s+and (?=the (?:contents?|abundances?|levels?|numbers?|proportions?)\b)|\balong with\b|\baccompanied by\b|\bas well as\b(?=[^,;]{0,40}\b(?:"
                    + UP + "|" + DOWN + r")\b)", re.I)


def genus_columns(frame):
    """Genus -> species columns. Placeholder and family-level names carry no usable genus."""
    out = defaultdict(list)
    for column in get_taxa_columns(frame):
        name = re.split(r"[ _]", column)[0]
        if re.fullmatch(r"[A-Z][a-z]{3,}", name) and not re.search(r"(?:aceae|ales|bacteria|Candidatus|Clostridia|Bacilli|Firmicutes|mycetes|Bacteroidetes)$", name):
            out[name].append(column)
    return dict(out)


def directions(sentence, genera):
    """{genus: +1 or -1} for findings stated about the disease group. Ambiguous wording returns nothing."""
    if OTHER_GROUP.search(sentence) or SKIP.search(sentence) or CONTROL_SIDE.search(sentence):
        return {}
    # "Cognitive decline" is the outcome, not a direction. Same length, so positions hold.
    sentence = re.sub(r"(?i)cognitive (?:declin|reduc)\w*", lambda m: "x" * len(m[0]), sentence)
    found, start = defaultdict(set), 0
    edges = [m.start() for m in CLAUSE.finditer(sentence)] + [len(sentence)]
    for edge in edges:
        clause, start = sentence[start:edge], edge
        cues = [(m.start(), 1 if m["up"] else -1) for m in CUE.finditer(clause)]
        names = [(m.start(), m[0]) for m in re.finditer(r"\b[A-Z][a-z]{3,}\b", clause) if m[0] in genera]
        if not cues or not names:
            continue
        leading = cues[0][0] < names[0][0]
        for where, genus in names:
            if len({d for _, d in cues}) == 1:
                found[genus].add(cues[0][1])
                continue
            side = [d for p, d in cues if p < where] if leading else [d for p, d in cues if p > where][:1]
            if side:
                found[genus].add(side[-1])
    return {g: d.pop() for g, d in found.items() if len(d) == 1}


def eligible(row):
    text = row["title"] + " " + row.get("abstract", "")
    return bool(SPELLED_OUT.search(text) and not OTHER_AD.search(text) and GUT.search(text) and not ANIMAL.search(text)
                and not SECONDARY.search(row.get("study_type", "") + " " + row["title"])
                and not MENDELIAN.search(text) and not OTHER_SITE.search(row["title"]))


def extract(rows, genera):
    """One vote per paper and genus; papers that contradict themselves are dropped for that genus."""
    votes, papers = [], 0
    for row in rows:
        if not row.get("abstract") or not eligible(row):
            continue
        papers += 1
        in_title, seen = bool(DISEASE.search(row["title"])), defaultdict(list)
        for offset, sentence in nlp.sentences(row["abstract"]):
            if in_title or DISEASE.search(sentence):
                for genus, sign in directions(sentence, genera).items():
                    seen[genus].append((sign, offset))
        for genus, hits in sorted(seen.items()):
            if len({s for s, _ in hits}) == 1:
                votes.append(dict(pmid=row["pmid"], genus=genus, direction=hits[0][0], start_char=hits[0][1]))
    return votes, papers


def cohort_directions(frame, columns):
    """Participant-level contrast: each subject's visits are averaged before testing."""
    from scipy.stats import mannwhitneyu
    out = {}
    for genus, names in columns.items():
        values = frame[names].astype(float).fillna(0).sum(axis=1)
        subject = values.groupby(frame["study_id"]).mean()
        label = frame.groupby("study_id")["Alzheimers"].first().loc[subject.index]
        case, control = subject[label == 1], subject[label == 0]
        if (subject > 0).sum() < 10:
            continue
        test = mannwhitneyu(case, control, alternative="two-sided")
        out[genus] = dict(rank_biserial=float(2 * test.statistic / (len(case) * len(control)) - 1),
                          p_value=float(test.pvalue), prevalence=float((subject > 0).mean()))
    return out


def compare(votes, cohort, min_papers=MIN_PAPERS):
    from scipy.stats import binomtest
    counts = defaultdict(Counter)
    for v in votes:
        counts[v["genus"]][v["direction"]] += 1
    rows = []
    for genus, c in counts.items():
        total = c[1] + c[-1]
        if total < min_papers or genus not in cohort:
            continue
        lean = (c[1] > c[-1]) - (c[1] < c[-1])
        here = cohort[genus]
        sign = (here["rank_biserial"] > 0) - (here["rank_biserial"] < 0)
        rows.append(dict(genus=genus, higher=c[1], lower=c[-1], literature_direction=lean,
                         consistency=max(c[1], c[-1]) / total, cohort_direction=sign, **here,
                         agreement=None if not lean or not sign else lean == sign))
    rows.sort(key=lambda r: (-(r["higher"] + r["lower"]), r["genus"]))
    judged = [r for r in rows if r["agreement"] is not None]
    agree = sum(r["agreement"] for r in judged)
    summary = dict(genera_compared=len(rows), genera_with_direction=len(judged), agree=agree,
                   genera_with_conflicting_papers=sum(min(r["higher"], r["lower"]) > 0 for r in rows),
                   genera_nominal_in_cohort=sum(r["p_value"] < .05 for r in rows))
    if judged:
        test = binomtest(agree, len(judged))
        ci = test.proportion_ci(method="wilson")
        summary.update(agreement=agree / len(judged), agreement_ci95=[float(ci.low), float(ci.high)],
                       p_value=float(test.pvalue))
    return rows, summary


def run(source, manifest, frame=None):
    frame = load_dataset_df(force_reload=True) if frame is None else frame
    columns = genus_columns(frame)
    meta = json.loads(Path(manifest).read_text())
    digest = hashlib.sha256()
    with Path(source).open("rb") as stream:
        def rows():
            for line in stream:
                digest.update(line)
                yield json.loads(line)
        votes, papers = extract(rows(), columns)
    if digest.hexdigest() != meta["sha256"]:
        raise ValueError("source does not match its manifest")
    cohort = cohort_directions(frame, columns)
    table, summary = compare(votes, cohort)
    sensitivity = {str(n): compare(votes, cohort, n)[1] for n in (2, 5)}
    return dict(version="concordance-v1", corpus=dict(version=meta["version"], sha256=meta["sha256"],
                records=meta["records"], cutoff=meta.get("cutoff")), min_papers=MIN_PAPERS,
                cohort_genera=len(columns), eligible_papers=papers, papers_with_direction=len({v["pmid"] for v in votes}),
                votes=len(votes), summary=summary, sensitivity_min_papers=sensitivity, genera=table, evidence=votes,
                notice="Rule-based reading of abstracts. Direction only, not effect size, causation or quality.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("source", "manifest", "output"):
        parser.add_argument(name)
    args = parser.parse_args()
    report = run(args.source, args.manifest)
    Path(args.output).write_text(json.dumps(report, indent=1, default=lambda v: v.item()) + "\n")
    print(json.dumps(report["summary"], indent=2))
