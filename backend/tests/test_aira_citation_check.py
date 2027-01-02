"""AIRA's citations are checked against PubMed's own record, never against AIRA's copy of it."""
from app.research import aira_citation_check as check

XML = """<PubmedArticleSet>
<PubmedArticle><MedlineCitation><PMID>7</PMID><Article><ArticleTitle>Butyrate and amyloid.</ArticleTitle>
<Abstract><AbstractText Label="BACKGROUND">Gut bacteria may matter.</AbstractText>
<AbstractText Label="RESULTS">Butyrate was associated with   lower amyloid burden in 89 adults.</AbstractText></Abstract>
<PublicationTypeList><PublicationType>Journal Article</PublicationType></PublicationTypeList></Article></MedlineCitation></PubmedArticle>
<PubmedArticle><MedlineCitation><PMID>8</PMID><Article><ArticleTitle>A withdrawn paper</ArticleTitle>
<Abstract><AbstractText>Anything.</AbstractText></Abstract>
<PublicationTypeList><PublicationType>Retracted Publication</PublicationType></PublicationTypeList></Article></MedlineCitation></PubmedArticle>
</PubmedArticleSet>"""
RECORDS = check.records(XML)
QUOTE = "Results: Butyrate was associated with lower amyloid burden in 89 adults."


def test_reads_pubmed_itself():
    assert RECORDS["7"]["title"] == "Butyrate and amyloid."
    assert "lower amyloid burden" in RECORDS["7"]["abstract"] and not RECORDS["7"]["retracted"]
    assert RECORDS["8"]["retracted"]


def test_a_quote_must_appear_word_for_word():
    good = check.check_source({"pmid": "7", "title": "Butyrate and amyloid", "claim": QUOTE}, RECORDS)
    assert good == {"resolves": True, "title_matches": True, "quote_in_abstract": True, "not_retracted": True}
    changed = check.check_source({"pmid": "7", "title": "Butyrate and amyloid.", "claim": QUOTE.replace("lower", "higher")}, RECORDS)
    assert changed["quote_in_abstract"] is False


def test_unknown_mismatched_and_retracted_sources_fail():
    assert check.check_source({"pmid": "99", "title": "x", "claim": "y"}, RECORDS) == {
        "resolves": False, "title_matches": False, "quote_in_abstract": False, "not_retracted": None}
    assert check.check_source({"pmid": "7", "title": "Another paper", "claim": QUOTE}, RECORDS)["title_matches"] is False
    assert check.check_source({"pmid": "8", "title": "A withdrawn paper", "claim": "Anything."}, RECORDS)["not_retracted"] is False


def test_coverage_counts_the_question_concepts_found_in_the_quote():
    assert check.coverage("Does butyrate lower amyloid burden?", QUOTE) == 1.0
    assert check.coverage("Does butyrate change tau?", QUOTE) == 0.5


def test_summary_gives_denominators_and_leaves_support_unreviewed():
    rows = [
        {"expect": "answer", "abstained": False, "sources": [
            {"checks": {"resolves": True, "title_matches": True, "quote_in_abstract": True, "not_retracted": True}, "coverage": 1.0, "supports": None},
            {"checks": {"resolves": True, "title_matches": False, "quote_in_abstract": False, "not_retracted": True}, "coverage": .5, "supports": None}]},
        {"expect": "answer", "abstained": True, "sources": []},
        {"expect": "abstain", "abstained": True, "sources": []},
        {"expect": "abstain", "abstained": False, "sources": []},
    ]
    summary = check.summarize(rows)
    assert summary["quote_in_abstract"] == {"passed": 1, "total": 2, "rate": .5}
    assert summary["answered_when_expected"] == {"passed": 1, "total": 2, "rate": .5}
    assert summary["abstained_when_expected"] == {"passed": 1, "total": 2, "rate": .5}
    assert summary["supports_claim"] == {"passed": 0, "total": 0, "rate": None}
    assert summary["mean_concept_coverage"] == .75


def test_the_question_set_includes_questions_aira_should_refuse():
    kinds = [expect for _, expect in check.QUESTIONS]
    assert kinds.count("abstain") >= 8 and kinds.count("answer") >= 25
    assert len({question for question, _ in check.QUESTIONS}) == len(check.QUESTIONS)


def test_saved_check_matches_its_own_rows_and_question_set():
    import json
    saved = json.loads(check.ARTIFACT.read_text(encoding="utf8"))
    assert [row["question"] for row in saved["rows"]] == [question for question, _ in check.QUESTIONS]
    assert saved["summary"] == check.summarize(saved["rows"])
    for row in saved["rows"]:
        assert row["abstained"] == (not row["sources"])


def test_judgments_rescore_the_saved_answers_without_asking_again(tmp_path, monkeypatch):
    import json
    saved = {"checked_on": "2027-01-02", "rows": [{"question": "q", "expect": "answer", "abstained": False, "sources": [
        {"pmid": "7", "claim": "c", "checks": dict.fromkeys(check.CHECKS, True), "coverage": 1.0, "supports": None},
        {"pmid": "8", "claim": "d", "checks": dict.fromkeys(check.CHECKS, True), "coverage": 1.0, "supports": None}]}]}
    artifact, review = tmp_path / "check.json", tmp_path / "review.csv"
    artifact.write_text(json.dumps(saved))
    review.write_text("question,number,pmid,title,quote,supports\nq,1,7,t,c,Yes\nq,2,8,t,d,\n")
    monkeypatch.setattr(check, "ARTIFACT", artifact)
    monkeypatch.setattr(check, "REVIEW", review)
    monkeypatch.setattr(check, "fetch", lambda pmids: (_ for _ in ()).throw(AssertionError("asked PubMed")))
    report = check.rescore()
    assert report["summary"]["supports_claim"] == {"passed": 1, "total": 1, "rate": 1.0}
    assert report["checked_on"] == "2027-01-02" and json.loads(artifact.read_text())["summary"] == report["summary"]
