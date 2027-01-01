"""Direction rules and cohort contrast for the literature comparison. All sentences are synthetic."""
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from app.research import literature_concordance as lc

GENERA = {"Faecalibacterium", "Roseburia", "Escherichia", "Bacteroides", "Blautia"}


@pytest.mark.parametrize("text,expected", [
    ("Faecalibacterium and Roseburia were decreased, whereas Escherichia was enriched in AD patients.",
     {"Faecalibacterium": -1, "Roseburia": -1, "Escherichia": 1}),
    ("AD patients showed lower Roseburia and higher Escherichia and Bacteroides.",
     {"Roseburia": -1, "Escherichia": 1, "Bacteroides": 1}),
    ("Blautia was higher in healthy controls than in AD patients.", {}),
    ("Blautia did not increase in AD patients.", {}),
    ("Blautia increased in AD patients after treatment.", {}),
    ("Blautia increased the risk of AD.", {}),
    ("Blautia was lower in patients with Parkinson's disease.", {}),
    ("Roseburia was lower in the AD group, and the contents of Escherichia were higher than in controls.",
     {"Roseburia": -1, "Escherichia": 1}),
    ("Blautia was measured in AD patients.", {}),
    ("Blautia was more abundant (p < 0.05) in nondementia patients.", {}),
    ("AD patients had more Dorea, while patients without AD had a greater abundance of Blautia.", {}),
    ("Blautia phages were decreased in AD patients.", {}),
    ("Patients with the Blautia enterotype were more likely to have cognitive decline in AD.", {}),
    ("AD patients had greater abundance of Blautia and smaller abundance of Roseburia.", {"Blautia": 1, "Roseburia": -1}),
])
def test_direction_rules(text, expected):
    assert lc.directions(text, GENERA) == expected


def paper(n, text, title="Gut microbiota in Alzheimer's disease", **extra):
    return dict(pmid=str(n), title=title, abstract=text, **extra)


def test_each_paper_votes_once_and_unsuitable_designs_are_excluded():
    text = "Blautia was decreased in AD patients. Blautia remained lower in AD patients."
    votes, papers = lc.extract([
        paper(1, text), paper(2, text, study_type="Systematic Review"), paper(3, text, title="Gut microbiota in AD mice"),
        paper(5, text, title="Gut microbiota in atopic dermatitis (AD) and dementia"),
        paper(6, text, title="Gut microbiota in AD"),
        paper(4, "Blautia was decreased in AD patients. Blautia was increased in AD patients."),
    ], GENERA)
    assert papers == 2
    assert votes == [dict(pmid="1", genus="Blautia", direction=-1, start_char=0)]


def test_cohort_contrast_weights_participants_not_visits():
    frame = pd.DataFrame(dict(study_id=np.repeat(range(20), 2), Alzheimers=np.repeat([0, 1], 20),
                              x=np.repeat(np.arange(20.0), 2)))
    once = lc.cohort_directions(frame, {"Blautia": ["x"]})
    more = lc.cohort_directions(pd.concat([frame, frame[frame.study_id == 0]]), {"Blautia": ["x"]})
    assert once == more and once["Blautia"]["rank_biserial"] == 1.0


def test_majority_and_agreement():
    votes = [dict(pmid=str(i), genus="Blautia", direction=d) for i, d in enumerate([-1, -1, 1])]
    here = dict(rank_biserial=-.2, p_value=.5, prevalence=1.0)
    [row], summary = lc.compare(votes, {"Blautia": here})
    assert row["literature_direction"] == -1 and row["agreement"] is True
    assert summary["genera_with_conflicting_papers"] == 1
    assert lc.compare(votes[:2], {"Blautia": here})[0] == []


def test_recorded_report_matches_its_evidence():
    path = Path(lc.__file__).parent / "artifacts/literature_concordance.json"
    report = json.loads(path.read_text())
    assert report["votes"] == len(report["evidence"])
    for row in report["genera"]:
        signs = [v["direction"] for v in report["evidence"] if v["genus"] == row["genus"]]
        assert (signs.count(1), signs.count(-1)) == (row["higher"], row["lower"])
    assert report["summary"]["agree"] == sum(r["agreement"] is True for r in report["genera"])
    assert not any("abstract" in v or "sentence" in v for v in report["evidence"])
