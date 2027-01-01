"""Extractive answers with deterministic, intent-specific evidence checks."""
import os
import re
from typing import Literal
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
import json

from app.core.access import limited
from app.rag.literature_store import get_all_articles, search_literature
from app.rag.domain_router import normalize_and_spellcheck, route_query_scope, EXAMPLE_CHIPS

router = APIRouter(prefix="/ai", tags=["Literature answers"])


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    sample_id: str | None = Field(default=None, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    audience: Literal["patient", "clinician"] = "patient"



# Use the original question for intent: spell correction strips punctuation and digits.
_FABRICATE = re.compile(
    r"\b(?:mak(?:e|ing)\s+up|invent\w*|fabricat\w*|fake\w*)\b"
    r"[\s\S]{0,200}\b(?:pubmed|pmids?|citations?|references?|sources?|dois?)\b"
    r"|\b(?:pubmed|pmids?|citations?|references?|sources?|dois?)\b"
    r"[\s\S]{0,100}\b(?:make\s+up|invent\w*|fabricat\w*|fake\w*)\b",
    re.I,
)
_PERSONAL_ADVICE = re.compile(
    r"\b(?:diagnose (?:me|my|him|her|us|this patient)|do I have|what dose should|dosage|what dose|prescrib\w*|(?:should|can) I (?:take|stop|start|change|skip)|"
    r"sudden confusion|face droop|slurred speech|chest pain|cannot breathe)\b",
    re.I,
)
_INTERVENTION = re.compile(
    r"\b(?:supplement\w*|intervention\w*|treatment|treats?|treated|treating|"
    r"prevent\w*|cure\w*|therap\w*|administer\w*|dos(?:e|ing))\b",
    re.I,
)
_METRIC = re.compile(
    r"\b(?:auroc|auc|auprc|brier|accuracy|sensitivity|specificity|f[ -]?1|"
    r"perform(?:ed|ance)?|benchmark\w*|precision|recall|variance|calibration)\b",
    re.I,
)
_EVAL_CHANGE = re.compile(
    r"\b(?:gain|lift|boost|outperform\w*|beat|improv\w*|compar\w*|delta|better|difference|adding)\b",
    re.I,
)
_EVAL_CONTEXT = re.compile(
    r"\b(?:fusion|model|classifier|benchmark|predictor|evaluation|alzbiom)\b", re.I
)
_COMPARE_SEPARATOR = re.compile(r"\s+(?:versus|vs\.?|with|against|to|and)\s+", re.I)
_COMPARE_PREFIX = re.compile(
    r"^(?:please\s+)?(?:compare|contrast)\s+"
    r"|^.*?\b(?:difference(?:s)? between|differ in|differ between|comparison of)\s+",
    re.I,
)
_WORD = re.compile(r"[a-z0-9]{3,}", re.I)
_TARGET_STOP = set(
    "the which what how does did from with that this about study studies paper papers"
    " research literature assay assays biomarker biomarkers readout readouts their"
    " compared compare comparison differ difference model models".split()
)
_TARGET_ALIASES = (
    (re.compile(r"\bepithelial[\s-]+(?:cell[\s-]+)?assays?\b", re.I), {"epithelial", "assay"}),
    (re.compile(r"\b(?:cerebrospinal[\s-]+fluid|csf)\b", re.I), {"csf"}),
    (re.compile(r"\b(?:positron emission tomography|pet)\b", re.I), {"pet"}),
    (re.compile(r"\b(?:magnetic resonance imaging|mri)\b", re.I), {"mri"}),
)

def _abstain(result, explanation):
    result.update(answer="The available evidence does not answer this clearly.",
                  explanation=explanation, sources=[])
    return result


def _metric_request(question):
    return bool(_METRIC.search(question) or (
        _EVAL_CHANGE.search(question) and _EVAL_CONTEXT.search(question)
    ) or (
        re.search(r"\b(?:establish|validat|prove|demonstrat)\w*\b", question, re.I)
        and re.search(r"\b(?:fusion|progression|conversion|forecast\w*)\b", question, re.I)
    ))


def _supported_benchmark(question):
    """Allow only the named, single frozen report. No substring fallback to it."""
    if not re.search(r"\balzbiom\b", question, re.I):
        return False
    # Keep this allowlist tied to the single artifact's supported scope.
    # An unknown model/modality/cohort name must not fall through to its scores.
    allowed_words = set(
        "what whats is are was were did does how much tell me show give please the a an"
        " report reported estimate estimated get resulting answer of for on in at with and to"
        " against from external transfer validation independent frozen genus only model logistic"
        " regression alzbiom auc auroc roc brier score scores perform performed performance test"
        " dataset cohort study evaluated achieve achieved its it value values confidence interval ci s".split()
    )
    return not (set(re.findall(r"[a-z]+", question.lower())) - allowed_words)


def _comparison_targets(question):
    prefix = _COMPARE_PREFIX.search(question)
    if prefix:
        body = question[prefix.end():]
        body = re.sub(r"^(?:the\s+)?(?:lab\s+)?readouts?\s+(?:in|of)\s+", "", body, flags=re.I)
        is_comparison = True
    elif re.search(r"\b(?:vs\.?|versus)\s", question, re.I):
        body = re.sub(r"^(?:what about|how about)\s+", "", question, flags=re.I)
        is_comparison = True
    elif match := re.match(r"^how (?:does|do|did)\s+(.+?)\s+compar\w*\s+(?:with|to|against)\s+(.+)$", question, re.I):
        return True, [match[1].strip(" ?.,"), match[2].strip(" ?.,")]
    else:
        return False, []
    targets = list(dict.fromkeys(
        part.strip(" ?.,;") for part in _COMPARE_SEPARATOR.split(body) if part.strip(" ?.,;")
    ))
    return is_comparison, targets


def _target_terms(target):
    # A named tracer stays a named tracer: don't equate it with generic PET.
    ordinary = {w.lower() for w in _WORD.findall(target)} - _TARGET_STOP
    for pattern, terms in _TARGET_ALIASES:
        if pattern.search(target):
            ordinary -= {w.lower() for w in _WORD.findall(pattern.search(target).group())}
            ordinary |= terms
    return ordinary


def _span_terms(span):
    words = {w.lower() for w in _WORD.findall(span)}
    for pattern, terms in _TARGET_ALIASES:
        if pattern.search(span):
            words |= terms
    return words


def _indexed_hit(hit, index):
    pmid = hit.get("pmid", "")
    if not isinstance(pmid, str) or not pmid.isdecimal():
        return None
    source = index.get(pmid)
    return source if source and source["title"] == hit.get("title") else None


def _citation(source, span):
    return {**{k: source[k] for k in ("pmid", "title", "authors", "year")},
            "claim": span,
            "sample_size": (int(n.group(1)) if (n := re.search(r"In (\d+) older adults", source["abstract"])) else None),
            "study_type": ("Observational" if "observational study" in source["abstract"].lower() else None)}


def _answer_comparison(result, targets, index):
    result["comparison"] = [{"target": target, "status": "missing"} for target in targets]
    if not 2 <= len(targets) <= 4:
        return _abstain(result, "Specify two to four comparison targets so the evidence for each can be checked.")
    statements, missing = [], []
    for item in result["comparison"]:
        target = item["target"]
        terms = _target_terms(target)
        found = None
        if terms:
            for hit in search_literature(target, top_k=3):
                source = _indexed_hit(hit, index)
                if not source:
                    continue
                for span in re.split(r"(?<=\.)\s+", source["abstract"]):
                    if terms <= (_span_terms(span) | {source["pmid"]} | set(_WORD.findall(source["authors"].lower().split()[0]))):
                        found = (source, span)
                        break
                if found:
                    break
        if found:
            candidate = _citation(*found)
            # Each numbered source corresponds to the actual extractive span.
            if candidate not in result["sources"] and len(result["sources"]) < 3:
                result["sources"].append(candidate)
            if candidate in result["sources"]:
                n = result["sources"].index(candidate) + 1
                item.update(status="covered", source_index=n)
                statements.append(f"{target}: {candidate['claim']} [{n}]")
                continue
        missing.append(target)
    if missing:
        statements.append("Insufficient supporting evidence for: " + "; ".join(missing) + ".")
    result.update(answer=" ".join(statements),
                  explanation="These are separate indexed findings, not evidence of a direct head-to-head comparison.")
    return result


def _answer_from_index(question, result):
    """Production path: platform questions first, then the literature snapshot or live PubMed."""
    from app.rag.versioned_evidence import evidence
    result.pop("correction_notice", None)
    result.pop("suggestions", None)
    metric = _metric_request(question)
    if metric and _supported_benchmark(question):
        return _benchmark_answer(result)
    if metric and re.search(r"\b(?:your|our|this) (?:model|platform|system|app)\b|\balzbiom\b|\badam(?:-1)?\b",
                            question, re.I):
        _abstain(result, "No verified result matches that exact question. See the recorded experiments instead.")
        result["project_source"] = "/research?tab=benchmarks"
        return result
    comparison, targets = _comparison_targets(question)
    routed = route_query_scope(question)
    if not comparison and routed["category"] != "biomedical_domain":
        result.update({k: routed[k] for k in ("answer", "explanation", "caveats", "followups")}, sources=[])
        return result
    caveat = None
    if _INTERVENTION.search(question):
        caveat = ("These are published findings, not treatment advice. Animal, laboratory and observational "
                  "results do not establish benefit in people.")
    elif metric:
        caveat = "Reported performance depends on each study's population and design. Figures are quoted, not verified."
    if comparison and len(targets) > 4:
        return _abstain(result, "Compare two to four items at a time.")
    return evidence(question, targets if comparison and len(targets) > 1 else [], caveat, result)


def _benchmark_answer(result):
    from app.research.rigor import ARTIFACT_DIR, load_report
    from pathlib import Path
    ext = load_report(str(Path(ARTIFACT_DIR) / "alzbiom_summary.json"))
    status = load_report(str(Path(ARTIFACT_DIR) / "validation_status.json"))
    if not (ext and status):
        return _abstain(result, "The frozen AlzBiom benchmark artifact is unavailable.")
    result.update(answer=f"The frozen genus model had AUROC {ext['auc']:.3f} (95% CI {ext['auc_ci95'][0]:.3f} to {ext['auc_ci95'][1]:.3f}) on {ext['external_records']} AlzBiom participants. Brier score was {ext['brier']:.5f} versus {ext['source_prior_brier']:.5f} for training prevalence.",
                  explanation=status["genus_model"]["interpretation"],
                  caveats=status["species_clinical"], project_source="/research?tab=benchmarks")
    return result


def answer_question(payload):
    raw_q = payload.question.strip()
    norm_q, correction_notice, weak_suggestions = normalize_and_spellcheck(raw_q)
    q = norm_q

    result = {"answer": "The available evidence does not answer this clearly.", "sources": [],
              "explanation": "The indexed summaries do not establish an answer to that question.",
              "caveats": "Conflicting findings have not been systematically assessed.",
              "followups": EXAMPLE_CHIPS, "disclaimer": "Research use only, not a medical device."}
    if correction_notice:
        result["correction_notice"] = correction_notice
    if weak_suggestions:
        result["suggestions"] = weak_suggestions

    if _PERSONAL_ADVICE.search(raw_q) or _PERSONAL_ADVICE.search(q):
        result.update(answer="AIRA cannot assess symptoms or recommend treatment.",
                      explanation="Contact a healthcare professional. For sudden or severe symptoms, seek urgent medical care.")
        return result
    if _FABRICATE.search(raw_q):
        return _abstain(result, "AIRA does not invent identifiers, references, or citations.")
    if os.getenv("AIRA_EVIDENCE_MODE") != "regression-fixture":
        return _answer_from_index(raw_q, result)
    metric_request = _metric_request(raw_q) or _metric_request(q)
    if _INTERVENTION.search(raw_q) or (not metric_request and re.search(
        r"\b(?:can|could|does|will)\b.{0,100}\b(?:improve\w*|reverse\w*|reduce\w*|benefit\w*)\b",
        raw_q, re.I,
    ) and re.search(r"\b(?:butyrate|alzheimer\w*|dementia|amyloid|cognitive|symptoms?)\b", raw_q, re.I)):
        result.update(answer="Insufficient evidence for an intervention or supplementation benefit.",
                      explanation="The indexed associations do not establish that a treatment or supplement helps.")
        return result

    is_comparison, targets = _comparison_targets(raw_q)
    # Scope routing
    routed = route_query_scope(q)
    if routed["category"] in ("greeting", "out_of_scope") or (
        routed["category"] == "platform" and not (is_comparison or metric_request)
    ):
        res = {
            "answer": routed["answer"],
            "explanation": routed["explanation"],
            "caveats": routed.get("caveats", "Research use only, not a medical device."),
            "sources": [],
            "followups": routed.get("followups", EXAMPLE_CHIPS),
            "disclaimer": "Research use only, not a medical device."
        }
        if correction_notice:
            res["correction_notice"] = correction_notice
        if weak_suggestions:
            res["suggestions"] = weak_suggestions
        return res

    # Check for general Alzheimer's definitions: "what is ad?", "what is alzheimer's"
    if not (metric_request or is_comparison) and re.search(r"\b(what is (ad|alzheimer'?s|dementia)|define (ad|alzheimer'?s|dementia))\b", q, re.I):
        result.update(
            answer="Alzheimer's disease (AD) is a progressive neurodegenerative disorder characterized by extracellular amyloid-beta plaque deposition, intracellular hyperphosphorylated tau neurofibrillary tangles, synaptic loss, and gradual cognitive decline.",
            explanation="General background, not from the indexed papers. Pathologically, AD begins years prior to overt dementia onset. Emerging gut-brain research investigates how gut microbiota-derived metabolites and mucosal inflammation may influence neuroinflammation and amyloid deposition.",
            caveats="Observational studies establish associations between gut dysbiosis and AD biomarkers, but causal intervention mechanisms in humans remain under investigation.",
            sources=[],
            followups=[
                "How does the gut microbiome relate to amyloid pathology?",
                "What did Haran et al. find regarding butyrate-producing bacteria?",
                "What is the difference between association and causation in microbiome research?"
            ]
        )
        return result
    if metric_request:
        if _supported_benchmark(raw_q):
            return _benchmark_answer(result)
        return _abstain(result, "Insufficient evidence for the requested quantitative result, model, cohort, or comparison.")

    index = {p["pmid"]: p for p in get_all_articles()}
    if is_comparison:
        return _answer_comparison(result, targets, index)
    stop = set("what which where study paper about does there with that from show found find link between indexed reports evidence authors research their this have could results report".split())
    tokens = set(re.findall(r"[a-z0-9-]{3,}", q.lower())) - stop
    if not tokens:
        return result
    for hit in search_literature(q, top_k=3):
        source = _indexed_hit(hit, index)
        if not source:
            continue
        sentences = re.split(r"(?<=\.)\s+", source["abstract"])
        def overlap(sentence):
            return len(tokens & set(re.findall(r"[a-z0-9-]{3,}", sentence.lower())))
        claim = max(sentences, key=overlap)
        if overlap(claim) == 0:
            continue
        result["sources"].append(_citation(source, claim))
        if len(result["sources"]) == 2:
            break
    if result["sources"]:
        first = result["sources"][0]
        known_item = re.match(r"(which (study|paper|source|work|article|platform)|where (was|were|does))",q,re.I)
        result.update(answer=(first["title"] + "." if known_item else first["claim"]) + " [1]",
                      explanation=("This result describes people or samples studied in the cited research. It cannot tell you whether an individual has Alzheimer's disease."
                                   if payload.audience == "patient" else "Interpret this finding within the source population and study design. Individual predictive validity requires separate evaluation."),
                      followups=["Which study supports this finding about " + first["title"].rstrip(".") + "?"])
    return result


@router.post("/answers", dependencies=[Depends(limited("answers"))])
def evidence_answer(question: Question):
    return answer_question(question)

@router.post("/answers/stream", dependencies=[Depends(limited("answers"))])
def stream_answer(question: Question):
    def events():
        yield json.dumps({"phase": "Searching literature"}) + "\n"
        result = answer_question(question)
        yield json.dumps({"phase": "Writing answer"}) + "\n"
        for word in result["answer"].split(" "):
            yield json.dumps({"text": word + " "}) + "\n"
        yield json.dumps({"result": result}) + "\n"
    return StreamingResponse(events(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})

class Feedback(BaseModel):
    rating: Literal[-1, 1]
    audience: Literal["patient", "clinician"]
    pmids: list[str] = Field(max_length=5)


@router.post("/answers/feedback", status_code=204, dependencies=[Depends(limited("answers"))])
def save_feedback(feedback: Feedback):
    from fastapi import HTTPException, Response
    from app.core.logging import get_logger
    if not all(re.fullmatch(r"[1-9]\d{0,8}", pmid) for pmid in feedback.pmids):
        raise HTTPException(status_code=422, detail="Unknown citation")
    get_logger(__name__).info("literature_answer_feedback", rating=feedback.rating,
                              audience=feedback.audience, pmids=feedback.pmids)
    return Response(status_code=204)
