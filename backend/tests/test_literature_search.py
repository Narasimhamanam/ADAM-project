"""Question analysis, answer checking and PubMed parsing. No network; texts are synthetic."""
import json

import httpx
import pytest

from app.rag import literature_answer, nlp, pubmed, versioned_evidence
from app.routers.answers import Question, answer_question


def names(question):
    return [g[0] for g in nlp.concepts(question)]


def test_question_analysis():
    assert names("What is the role of gut microbiota in AD?") == ["Alzheimer's disease", "gut microbiome"]
    assert names("does PPI use raise dementia risk") == ["dementia", "proton pump inhibitors", "raise", "risk"]
    assert "positron emission tomography" not in names("Do pet owners get dementia?")
    assert nlp.question_type("Is butyrate lower in AD?") == "yes_no"
    assert nlp.question_type("How many papers mention butyrate?") == "count"


def test_sentence_offsets_are_exact():
    text = "Background text (Smith et al. 2019) here. F. prausnitzii was lower. Was it?  Yes, p = 0.03."
    found = list(nlp.sentences(text))
    assert len(found) == 4
    assert len(list(nlp.sentences("It occurs in Alzheimer's. Thus it matters."))) == 2
    assert all(text[o:o + len(s)] == s for o, s in found)


def row(text, title="Synthetic paper", n=1):
    return dict(id=str(n), field="abstract", start_char=0, excerpt=text,
                meta=dict(title=title, source_id=f"PMID:{n}", pmid=str(n)))


def test_ranking_prefers_findings_and_drops_partial_matches():
    groups = nlp.concepts("butyrate and amyloid")
    rows = [row("We aimed to assess butyrate and amyloid in adults here.", n=1),
            row("Butyrate was significantly associated with lower amyloid burden.", n=2),
            row("Walking speed was measured with a stopwatch in amyloid clinics.", n=3)]
    ranked = literature_answer.rank(rows, groups, [1, 1], "open")
    assert [r["meta"]["pmid"] for r in ranked] == ["2", "1"]


def test_synthesis_check_removes_unsupported_sentences():
    rows = [row("Butyrate was associated with lower amyloid burden in 89 adults.")]
    good = "Butyrate was associated with lower amyloid burden in 89 adults [1]."
    for bad in ("Butyrate was associated with lower amyloid burden in 98 adults [1].",
                "Butyrate was associated with lower amyloid burden [2].",
                "Butyrate was associated with lower amyloid burden.",
                "Butyrate was not associated with amyloid burden [1].",
                "Curcumin reverses memory loss in transgenic mice [1]."):
        assert literature_answer.check_synthesis(f"{good} {bad}", rows) == good


XML = """<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>{pmid}</PMID><Article><Journal><JournalIssue>
<PubDate><Year>2020</Year></PubDate></JournalIssue></Journal><ArticleTitle>Synthetic <i>butyrate</i> paper</ArticleTitle>
<Abstract><AbstractText Label="RESULTS">Butyrate was associated with lower amyloid burden.</AbstractText></Abstract>
<PublicationTypeList><PublicationType>{kind}</PublicationType></PublicationTypeList></Article></MedlineCitation>
</PubmedArticle></PubmedArticleSet>"""


def test_parser_keeps_markup_text_and_excludes_retractions():
    [found] = pubmed.parse(XML.format(pmid=7, kind="Review"))
    assert found["title"] == "Synthetic butyrate paper" and found["study_type"] == "Review"
    assert found["abstract"] == "Results: Butyrate was associated with lower amyloid burden."
    assert list(pubmed.parse(XML.format(pmid=7, kind="Retracted Publication"))) == [{"retracted": "7"}]


def test_run_together_headings_are_separated():
    assert pubmed.tidy("BackgroundThe gut matters.ResultsWe found it. Results differed.") == \
        "Background: The gut matters. Results: We found it. Results differed."


@pytest.fixture
def live(monkeypatch):
    sent, state = [], {"status": 200}

    def handle(request):
        sent.append(dict(httpx.QueryParams(request.content.decode())))
        if state["status"] != 200:
            return httpx.Response(state["status"])
        if "efetch" in request.url.path:
            return httpx.Response(200, text=XML.format(pmid=7, kind="Journal Article"))
        return httpx.Response(200, json={"esearchresult": {"count": "12", "idlist": ["7"]}})
    monkeypatch.setattr(pubmed, "shared_client", lambda: client)
    client = httpx.Client(transport=httpx.MockTransport(handle))
    versioned_evidence.topic_total.cache_clear()
    monkeypatch.setattr(pubmed.time, "sleep", lambda s: None)
    for name in ("AIRA_EVIDENCE_MODE", "AIRA_READ_DSN", "AIRA_INDEX_VERSION"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("AIRA_LIVE_PUBMED", "true")
    return sent, state


def test_live_search_cites_pubmed_and_sends_no_sample_id(live):
    sent, _ = live
    out = answer_question(Question(question='butyrate") OR cancer[ti] and amyloid', sample_id="FB100"))
    assert out["index_version"] == "pubmed-live"
    out = answer_question(Question(question="butyrate and amyloid burden", sample_id="FB100"))
    assert out["sources"][0]["pmid"] == "7" and out["answer"].endswith("[1]")
    assert "FB100" not in json.dumps(sent)
    assert not any("[ti]" in s.get("term", "") for s in sent)


def test_live_failure_reports_unavailable(live):
    live[1]["status"] = 503
    out = answer_question(Question(question="butyrate and amyloid"))
    assert out["index_status"] == "unavailable" and not out["sources"]


def test_a_second_question_reuses_the_connection_and_the_topic_count(live):
    sent, _ = live
    counts = lambda: sum(s.get("retmax") == "0" for s in sent)
    first = answer_question(Question(question="butyrate and amyloid burden"))
    second = answer_question(Question(question="butyrate and amyloid burden"))
    assert counts() == 1
    assert first["index_coverage"] == second["index_coverage"] == {"documents": 12, "chunks": 12}


def test_pubmed_connections_are_shared_between_questions():
    assert pubmed.shared_client() is pubmed.shared_client()


def test_the_server_gets_ready_for_the_first_question(live, monkeypatch):
    sent, state = live
    versioned_evidence.warm()
    assert [s["retmax"] for s in sent] == ["0"]
    answer_question(Question(question="butyrate and amyloid burden"))
    assert sum(s.get("retmax") == "0" for s in sent) == 1
    sent.clear()
    versioned_evidence.topic_total.cache_clear()
    monkeypatch.setenv("AIRA_LIVE_PUBMED", "false")
    versioned_evidence.warm()
    assert not sent
    monkeypatch.setenv("AIRA_LIVE_PUBMED", "true")
    state["status"] = 503
    versioned_evidence.warm()  # An outage at start-up must not stop the server.


def test_a_slow_pubmed_is_named_as_slow_within_the_time_limit(live, monkeypatch):
    clock = [1000.0]

    def hang(*args, **kwargs):
        clock[0] += kwargs["timeout"]
        raise httpx.ReadTimeout("no reply")
    monkeypatch.setattr(pubmed, "_last", [0.0])
    monkeypatch.setattr(pubmed.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(pubmed.time, "sleep", lambda s: clock.__setitem__(0, clock[0] + s))
    monkeypatch.setattr(pubmed.shared_client(), "post", hang)
    out = answer_question(Question(question="butyrate and amyloid"))
    assert clock[0] - 1000 <= versioned_evidence.LIVE_SECONDS
    assert out["answer"] == "PubMed took too long to answer."
    assert str(versioned_evidence.LIVE_SECONDS) in out["explanation"] and not out["sources"]


def test_scope_answers_do_not_need_an_index(live):
    assert "ADAM" in answer_question(Question(question="What is ADAM?"))["answer"]
    assert "index_version" in answer_question(Question(question="What is ADAM10 butyrate amyloid?"))
    assert not live[0] or all("FB" not in s.get("term", "") for s in live[0])


@pytest.mark.parametrize("reply,mode", [
    ("Lower amyloid burden was associated with butyrate [1].", "checked_synthesis"),
    ("Butyrate cured 40 patients [1].", "quotations"),
    ("NONE", "quotations"),
])
def test_language_model_answers_are_used_only_when_they_pass(live, monkeypatch, reply, mode):
    from types import SimpleNamespace
    from app.rag import groq_client
    fake = SimpleNamespace(is_available=True, generate_text=lambda *a, **k: SimpleNamespace(is_success=True, content=reply))
    monkeypatch.setattr(groq_client, "get_groq_client", lambda: fake)
    monkeypatch.setenv("AIRA_LLM_SYNTHESIS", "true")
    out = answer_question(Question(question="butyrate and amyloid burden"))
    assert out["answer_mode"] == mode
    assert ("cured" in out["answer"]) is False


def test_live_search_is_the_default_and_an_outage_is_named(monkeypatch):
    import httpx
    from app.rag import pubmed
    for name in ("AIRA_LIVE_PUBMED", "AIRA_READ_DSN", "AIRA_INDEX_VERSION", "AIRA_EVIDENCE_MODE"):
        monkeypatch.delenv(name, raising=False)

    def down(*args, **kwargs):
        raise httpx.ConnectError("down")
    monkeypatch.setattr(pubmed, "search", down)
    assert answer_question(Question(question="butyrate and amyloid"))["answer"] == "PubMed did not respond."


@pytest.mark.parametrize("question,author", [
    ("What did Haran et al. find regarding butyrate-producing bacteria?", "Haran"),
    ("What did Haran find about P-glycoprotein?", "Haran"),
    ("What did Park and Lee et al. report?", "Park"),
    ("Smith and colleagues on tau", "Smith"),
    ("Does butyrate reduce amyloid?", None),
    ("Did Lecanemab show benefit?", None),
])
def test_named_author(question, author):
    found, rest = nlp.split_author(question)
    assert found == author and (not author or author not in rest)


def test_author_question_searches_only_that_author(monkeypatch):
    from app.rag import pubmed
    versioned_evidence.topic_total.cache_clear()
    monkeypatch.setenv("AIRA_LIVE_PUBMED", "true")
    for name in ("AIRA_READ_DSN", "AIRA_INDEX_VERSION", "AIRA_EVIDENCE_MODE"):
        monkeypatch.delenv(name, raising=False)
    terms = []
    monkeypatch.setattr(pubmed, "search", lambda client, term, **k: terms.append(term) or (0, []))
    out = answer_question(Question(question="What did Haran et al. find regarding butyrate-producing bacteria?"))
    assert len(terms) > 2 and all("Haran[au]" in t for t in terms[1:])
    assert out["sources"] == []


def test_definition_prefers_a_sentence_that_defines():
    groups = nlp.concepts("What is AD?")
    score = lambda text: nlp.score_passage(groups, [1.0], "Alzheimer's disease", text, "definition")[0]
    assert score("Alzheimer's disease (AD) is a neurodegenerative disorder with memory loss.") > score(
        "Conclusions: Alzheimer's disease incidence decreased significantly in this study.")
