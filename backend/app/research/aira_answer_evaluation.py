"""Offline AIRA evaluation. Claim judgments must be supplied, never inferred from PMIDs."""

from collections.abc import Sequence


def score_answer(result, index, claim_judgments: Sequence[bool | None] | None = None):
    """Return independent rates with denominators, or None when not evaluated.

    Each judgment refers to one numbered source and whether its cited span
    supports the claim made in answer to the actual question. Supply None for
    unreviewed sources. Comparison coverage credits honest missing disclosures;
    it is not the fraction of targets with substantive evidence.
    """
    sources = result.get("sources", [])
    identifiers = [
        source.get("pmid") in index
        and all(source.get(k) == index[source["pmid"]].get(k) for k in ("title", "authors", "year"))
        for source in sources
    ]
    if claim_judgments is not None and len(claim_judgments) != len(sources):
        raise ValueError("Provide one claim judgment per source, or None")
    judgments = [v for v in (claim_judgments or ()) if v is not None]

    # Check the literal disclosure or numbered citation rendered to the user,
    # not only the status metadata.
    answer = result.get("answer", "")
    answer_text, _, disclosure = answer.partition("Insufficient supporting evidence for: ")
    targets = result.get("comparison", [])
    missing = set(disclosure.rstrip(".").split("; ")) if disclosure else set()
    accounted = []
    for target in targets:
        source_index = target.get("source_index")
        accounted.append(
            (
                target.get("status") == "missing" and target["target"] in missing
            ) or (
                target.get("status") == "covered"
                and isinstance(source_index, int) and 1 <= source_index <= len(sources)
                and identifiers[source_index - 1]
                and f"{target['target']}: {sources[source_index - 1]['claim']} [{source_index}]" in answer_text
            )
        )

    def rate(flags):
        return {"passed": sum(flags), "total": len(flags),
                "rate": sum(flags) / len(flags) if flags else None}

    return {
        "identifier_validity": rate(identifiers),
        "citation_entailment": rate(judgments),
        "comparison_completeness": rate(accounted),
    }
