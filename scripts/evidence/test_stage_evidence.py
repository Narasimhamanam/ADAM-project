from contextlib import closing
import hashlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from stage_evidence import build


class StagingTests(unittest.TestCase):
    def test_resume_and_rights(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            src, manifest, db = [root / k for k in ("source","manifest","index")]
            row = dict(source_id="synthetic-a",title="Example",provenance="synthetic")
            rows = [row, row, dict(row,source_id="synthetic-b",abstract="Evidence span.")]
            def write(records):
                src.write_bytes(b"".join(json.dumps(r).encode()+b"\n" for r in records))
                manifest.write_text(json.dumps(dict(version="test",source="synthetic",
                    rights_reference="test-generated",sha256=hashlib.sha256(src.read_bytes()).hexdigest(),
                    records=len(records))))
            write(rows)
            decode = json.loads
            with patch("stage_evidence.json.loads",side_effect=[decode(manifest.read_text()),row,RuntimeError("interrupt")]):
                with self.assertRaises(RuntimeError):
                    build(src,manifest,db,batch=1)
            with closing(sqlite3.connect(db)) as con:
                self.assertEqual(con.execute("SELECT rows_read,ready FROM progress").fetchone(),(1,0))
            result = build(src,manifest,db)
            self.assertEqual(result,dict(version="test",source_rows=3,unique_source_ids=2,with_body=1,chunks=3))
            self.assertEqual(build(src,manifest,db),result)
            with closing(sqlite3.connect(db)) as con:
                self.assertEqual(con.execute("SELECT excerpt FROM chunks WHERE chunks MATCH 'span'").fetchone(),("Evidence span.",))
            write([dict(row,full_text="Unlicensed")])
            with self.assertRaisesRegex(ValueError,"separate staging"):
                build(src,manifest,db)
            with self.assertRaisesRegex(ValueError,"rights"):
                build(src,manifest,root/"new")
            src.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError,"checksum"):
                build(src,manifest,db)


if __name__ == "__main__":
    unittest.main()
