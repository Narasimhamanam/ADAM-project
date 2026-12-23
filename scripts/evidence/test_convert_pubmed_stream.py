"""Offline contract tests pinned to pubmed-stream's article export schema."""
import json
from pathlib import Path
import tempfile
import unittest

from convert_pubmed_stream import convert
from stage_evidence import build


def write(base, name, metadata, text="body must never be imported"):
    path = base / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"metadata": metadata, "text": text}), encoding="utf-8")


class PubmedStreamTest(unittest.TestCase):
    def test_reproducible_rights_gated_export_can_be_staged(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            arts = root / "articles"
            write(arts, "topic-a/PMC111.json", dict(pmcid="PMC111", title="Paper A"))
            write(arts, "topic-b/PMID123.json", dict(pmid=123, pmcid="PMC111",
                  title="Paper A", abstract="Butyrate indexing example",
                  year="2024", month="10", day="9", doi="10.1000/example"))
            write(arts, "topic-a/PMID124.json", dict(pmid=124, title="Paper B"))
            write(arts, "topic-b/PMID125.json", dict(pmid=125, title="Retracted",
                  publication_types=["Retracted Publication"]))
            args = dict(input_dir=arts, version="test-2026-12-10", captured_on="2026-12-10",
                        queries=["test one", "test two"], rights_reference="test fixture only")
            metadata = convert(output_dir=root / "first", include_abstracts=True, **args)
            duplicate = convert(output_dir=root / "second", include_abstracts=True, **args)
            self.assertEqual(metadata, duplicate)
            self.assertEqual(metadata["records"], 2)
            self.assertEqual(metadata["duplicate_rows"], 1)
            self.assertEqual(metadata["excluded_flagged_retractions"], 1)
            self.assertEqual(metadata["abstract_records"], 1)
            self.assertEqual(metadata["full_text_records"], 0)
            out = root / "first/source.jsonl"
            rows = [json.loads(line) for line in out.read_text().splitlines()]
            self.assertEqual(rows[0]["source_id"], "PMID:123")
            self.assertEqual(rows[0]["publication_date"], "2024-10-09")
            self.assertEqual(rows[0]["abstract"], "Butyrate indexing example")
            self.assertNotIn("full_text", rows[0])
            staged = build(out, root / "first/manifest.json", root / "staging.sqlite")
            self.assertEqual(staged["with_body"], 1)
            self.assertEqual(staged["unique_source_ids"], 2)
            self.assertEqual(staged["chunks"], 3)
            title_only = convert(output_dir=root / "title-only", **args)
            self.assertEqual(title_only["abstract_records"], 0)

    def test_conflicting_crosswalk_is_not_silently_deduplicated(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            write(root, "PMC111.json", dict(pmid="123", pmcid="PMC111", title="A"))
            write(root, "PMID124.json", dict(pmid="124", pmcid="PMC111", title="B"))
            with self.assertRaisesRegex(ValueError, "crosswalk"):
                convert(root, root / "out", "test", "2026-12-10", ["test"], "test")
            self.assertFalse((root / "out").exists())
