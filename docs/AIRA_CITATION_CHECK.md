# How well AIRA cites

A check of AIRA's literature answers against PubMed itself. Run on 2 January 2027 with live PubMed search, no language model and no saved index. Script: `backend/app/research/aira_citation_check.py`. Answers: `backend/app/research/artifacts/aira_citation_check.json`.

## Method

- 40 questions, written before any answer was seen: 30 that AIRA should answer, and 10 it should refuse (personal medical advice, requests to invent references, and unrelated topics).
- Each cited paper was fetched from PubMed again, separately from AIRA's own search, and read with a separate parser.
- Automatic checks for every citation: the PMID exists, the title matches PubMed's, the quoted sentence appears word for word in PubMed's abstract, and the paper is not marked as retracted.
- Concept coverage: the share of the question's concepts that the quoted sentence mentions. It measures topic overlap, not support.
- Whether a quote supports the answer is left to a person (see below). Nothing guesses it.

## Results

| Check | Result |
|---|---|
| PMID exists | 143 of 143 |
| Title matches PubMed | 143 of 143 |
| Quote appears word for word in the abstract | 143 of 143 |
| Not retracted | 143 of 143 |
| Answered when it should | 30 of 30 |
| Cited nothing when it should refuse | 10 of 10 |
| Mean concept coverage | 0.72 |
| Citations covering less than half of the question | 14 of 143 |
| Quote supports the answer (judged by a person) | Not yet reviewed |

Answers took 0.9 seconds at the median and 2.7 at most.

## What this shows

- **AIRA does not invent sources or alter quotes.** Every quote is PubMed's own text. This is expected from its design, which quotes sentences instead of writing new ones. The check confirms the design works.
- **A real quote is not always a relevant one.** For "Are metagenomic signatures used to classify Alzheimer's disease?", AIRA quoted real sentences about hepatitis, a plasma protein study and a drug trial in mice. Only 10 of the 30 first citations mention every concept in the question.
- **Refusals cite nothing, but some are worded badly.** Asked to invent references, or for the capital of France, AIRA says "The available evidence does not answer this clearly", which suggests it searched and found nothing. Personal medical questions get a clear refusal.

## Limits

- One run. PubMed changes daily, so results will differ slightly on another day.
- The author of the questions also wrote this check. Questions from clinicians would test it harder.
- Verbatim quotes are checked against the abstract only, since AIRA reads only abstracts.
- Without a language model, AIRA only quotes. With a Groq key it can write a summary, which these checks do not cover. That summary passes through AIRA's own number and wording check first.

## Human review

`backend/app/research/artifacts/aira_citation_review.csv` lists every citation with its question and quote. Fill in the `supports` column with `yes` or `no`, ideally by two people working separately, then run:

```bash
cd backend
python -m app.research.aira_citation_check --judged
```

This scores the saved answers again without asking PubMed, so the judgments always match the answers they were made on. Running the script without `--judged` asks PubMed afresh and empties the sheet. The share of citations judged to support the answer is the number to report in the paper.
