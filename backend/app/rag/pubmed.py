"""Minimal NCBI E-utilities client shared by the corpus harvester and live AIRA search."""
import os
import re
import threading
import time
import xml.etree.ElementTree as ET
from functools import lru_cache

import httpx

BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
# Topics from Table 1 of the ADAM-1 paper (PMID 41036149).
TOPICS = {
    "Alzheimer's disease": '(Alzheimer Disease[MeSH Terms] OR Alzheimer*[Title/Abstract])',
    "Gut microbiome": '(gastrointestinal microbiome[MeSH Terms] OR "gut microbiome"[Title/Abstract]'
                      ' OR "gut microbiota"[Title/Abstract])',
    "Immunosenescence": '(immunosenescence[MeSH Terms] OR immunosenescence[Title/Abstract])',
    "Gut-brain axis": '(brain-gut axis[MeSH Terms] OR "gut-brain axis"[Title/Abstract]'
                      ' OR "brain-gut axis"[Title/Abstract])',
}
_lock, _last = threading.Lock(), [0.0]
REQUEST_SECONDS = 10


@lru_cache(maxsize=1)
def shared_client():
    """One client for the life of the server, so later questions skip the secure connection set-up."""
    return httpx.Client(timeout=REQUEST_SECONDS, limits=httpx.Limits(keepalive_expiry=60))


def _left(deadline):
    """Seconds until the deadline. Raises once it has passed."""
    if deadline is None:
        return float("inf")
    left = deadline - time.monotonic()
    if left <= 0:
        raise httpx.ReadTimeout("The time allowed for PubMed has passed")
    return left


def call(endpoint, client, deadline=None, **params):
    """Rate-limited POST with retries. NCBI allows 3 requests a second, or 10 with a key.

    With a deadline, in time.monotonic() seconds, waiting and retrying stop there.
    """
    key = os.getenv("NCBI_API_KEY")
    if key:
        params["api_key"] = key
    for attempt in range(5):
        with _lock:
            wait = _last[0] + (0.11 if key else 0.36) - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            _last[0] = time.monotonic()
        try:
            limit = {"timeout": min(REQUEST_SECONDS, _left(deadline))} if deadline else {}
            response = client.post(BASE + endpoint, data={"db": "pubmed", "tool": "adam-aira", **params}, **limit)
            if response.status_code == 200:
                return response
            # NCBI intermittently answers valid requests with 400, so that is retried too.
            if response.status_code not in (400, 429, 500, 502, 503, 504):
                response.raise_for_status()
        except httpx.TransportError:
            if attempt == 4:
                raise
        time.sleep(min(2 ** attempt, _left(deadline)))
    raise httpx.HTTPError(f"PubMed {endpoint} did not succeed after retries")


def search(client, term, deadline=None, **params):
    data = call("esearch.fcgi", client, deadline, term=term, retmode="json", **params).json()["esearchresult"]
    if "ERROR" in data or "count" not in data:
        raise ValueError(f"PubMed rejected the query: {data.get('ERROR', 'no count returned')}")
    return int(data["count"]), data.get("idlist", [])


def _text(node):
    return re.sub(r"\s+", " ", "".join(node.itertext())).strip() if node is not None else ""


HEADINGS = re.compile(r"(^|[.?!)]\s*)((?:Background|Introduction|Objectives?|Aims?|Purpose|Materials and Methods|Methods|"
                      r"Results|Findings|Conclusions?|Discussion|Significance))(?=[A-Z][a-z]|[A-Z] )")


def tidy(text):
    """Separate headings that some publishers run into the first word ("ResultsThe")."""
    return HEADINGS.sub(lambda m: (m[1].rstrip() + " " if m[1] else "") + m[2] + ": ", text)


def parse(xml):
    """Yield AIRA source records. Retracted articles and retraction notices are left out."""
    for article in ET.fromstring(xml).iter("PubmedArticle"):
        cite = article.find("MedlineCitation")
        pmid, body = _text(cite.find("PMID")), cite.find("Article")
        types = [_text(t) for t in body.iter("PublicationType")]
        if {"Retracted Publication", "Retraction of Publication"} & set(types):
            yield {"retracted": pmid}
            continue
        title = re.sub(r"^\[(.*)\]\.?$", r"\1", _text(body.find("ArticleTitle")))
        if not title:
            continue
        parts = []
        for node in body.findall("Abstract/AbstractText"):
            label, text = node.get("Label"), _text(node)
            if text:
                parts.append(f"{label.capitalize()}: {text}" if label and label != "UNLABELLED" else text)
        when = body.find("Journal/JournalIssue/PubDate")
        year = _text(when.find("Year")) or _text(when.find("MedlineDate"))[:4] if when is not None else ""
        row = {"source_id": f"PMID:{pmid}", "pmid": pmid, "title": title,
               "provenance": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"}
        names = [" ".join(filter(None, (_text(a.find("LastName")), _text(a.find("Initials")))))
                 or _text(a.find("CollectiveName")) for a in body.findall("AuthorList/Author")]
        names = [n for n in names if n]
        if names:
            row["authors"] = ", ".join(names if len(names) <= 4 else [*names[:3], "et al.", names[-1]])
        if journal := _text(body.find("Journal/Title")):
            row["journal"] = journal
        if re.fullmatch(r"\d{4}", year):
            row["publication_date"] = year
        doi = next((_text(i) for i in article.findall("PubmedData/ArticleIdList/ArticleId")
                    if i.get("IdType") == "doi"), "")
        if doi:
            row["doi"] = doi
        useful = [t for t in types if t not in {"Journal Article", "English Abstract"} and "Research Support" not in t]
        if useful:
            row["study_type"] = "; ".join(useful)
        if parts:
            row["abstract"] = tidy(" ".join(parts))
        yield row


def fetch(client, pmids, deadline=None):
    for attempt in range(3):
        try:
            return list(parse(call("efetch.fcgi", client, deadline, id=",".join(pmids), retmode="xml").content))
        except ET.ParseError:  # A cut-off response is not valid XML.
            if attempt == 2:
                raise
