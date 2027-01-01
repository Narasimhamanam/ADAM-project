from datetime import date
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import harvest_pubmed as h
from stage_evidence import build, spans


class HarvestTests(unittest.TestCase):
    def test_split_resume_and_stage(self):
        ids = [str(i) for i in range(1, 12)]
        fetched = []

        def search(client, term, **kwargs):
            start, end = term.split("AND ")[-1].split("[")[0].split(":")
            inside = [i for i in ids if start <= f"2000/01/{int(i):02}" <= end]
            return len(inside), inside[:h.CAP]

        def fetch(client, batch):
            fetched.append(batch)
            return [{"retracted": i} if i == "3" else
                    dict(source_id="PMID:" + i, pmid=i, title="Synthetic " + i, provenance="synthetic",
                         abstract="Body\u2028text " + i) for i in batch]
        with tempfile.TemporaryDirectory() as folder, patch.object(h, "CAP", 4), \
                patch.object(h, "search", search), patch.object(h, "fetch", fetch):
            args = (folder, "v", date(2000, 1, 31), "test")
            first = h.harvest(*args, topics={"a": "x", "b": "y"}, client=object(), batch=5)
            self.assertEqual((first["records"], first["excluded_retracted"], first["requested"]), (10, 1, 11))
            calls = len(fetched)
            self.assertEqual(h.harvest(*args, topics={"a": "x", "b": "y"}, client=object(), batch=5), first)
            self.assertEqual(len(fetched), calls)
            with self.assertRaisesRegex(ValueError, "different harvest"):
                h.harvest(*args, topics={"a": "z"}, client=object())
            staged = build(Path(folder) / "source.jsonl", Path(folder) / "manifest.json", Path(folder) / "db")
            self.assertEqual(staged["with_body"], 10)

    def test_spans_are_contiguous_and_end_on_sentences(self):
        text = "One sentence here. " * 30 + "x" * 150
        parts = list(spans(text, 100))
        self.assertEqual("".join(p for _, p in parts), text)
        self.assertTrue(all(text[o:o + len(p)] == p and len(p) <= 100 for o, p in parts))
        self.assertTrue(parts[0][1].endswith("here. "))


if __name__ == "__main__":
    unittest.main()
