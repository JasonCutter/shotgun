from __future__ import annotations

import sys
import unittest
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "adapters" / "document-format-python"))

from pdf_scan_ocr import ocr_lines, scan_region
from pdf_scan_reread import line_crop_pixels
from pdf_scan_review import reviewed_scan_regions
from pdf_scan_review_candidates import add_candidate_rereads, compare_reread, temperature_review_candidates
from worker import ValidationOverflow, pdf_blocks


class PdfScanOcrTest(unittest.TestCase):
    def test_only_large_scan_without_overlapping_native_text_is_eligible(self):
        bounds = (0, 0, 100, 100)
        page = SimpleNamespace(
            rotation=0, mediabox=bounds, cropbox=bounds, bbox=bounds, width=100, height=100,
            chars=[{"text": "Header", "x0": 4, "x1": 12, "top": 0, "bottom": 5}],
            images=[{"x0": 0, "x1": 100, "top": 10, "bottom": 100}],
        )
        self.assertEqual(scan_region(page), (0, 10, 100, 100))
        page.chars[0]["bottom"] = 11
        self.assertIsNone(scan_region(page))
        page.chars.clear()
        page.images[0]["bottom"] = 35
        self.assertIsNone(scan_region(page))

    def test_word_boxes_group_by_line_and_reject_coordinates_outside_raster(self):
        tsv = (
            "level\tblock_num\tpar_num\tline_num\tleft\ttop\twidth\theight\ttext\n"
            "4\t1\t1\t1\t2\t3\t17\t5\t\n"
            "5\t1\t1\t1\t2\t4\t7\t4\tto\n"
            "5\t1\t1\t1\t10\t3\t9\t5\t-4°F\n"
            "5\t1\t1\t2\t1\t12\t10\t5\tcontinued\n"
        )
        self.assertEqual(ocr_lines(tsv, 20, 20), [
            ("to -4°F", (2, 3, 19, 8)),
            ("continued", (1, 12, 11, 17)),
        ])
        self.assertEqual(ocr_lines(tsv, 18, 20), [])

    def test_review_is_bound_to_pdf_bytes_and_the_exact_ocr_area(self):
        pdf = b"the immutable PDF"
        lines = [("lowered to ~-4°F", (10, 20, 80, 30)), ("and stabilized", (10, 32, 70, 43))]
        review = {
            "schemaVersion": "1.0.0",
            "pdfSha256": sha256(pdf).hexdigest(),
            "regions": [{
                "page": 1, "firstLine": 0, "lineCount": 2,
                "ocrLinesSha256": sha256(
                    json.dumps(lines, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                ).hexdigest(),
                "transcription": "lowered to -4°F and stabilized",
            }],
        }
        self.assertEqual(
            reviewed_scan_regions(pdf, review, {1: lines}),
            {1: [("lowered to -4°F and stabilized", (10, 20, 80, 43), None)]},
        )
        self.assertEqual(reviewed_scan_regions(pdf + b"x", review, {1: lines}), {})
        self.assertEqual(reviewed_scan_regions(pdf, review, {2: lines}), {})
        self.assertEqual(reviewed_scan_regions(
            pdf, review, {1: [("lowered to ~-4°F", (11, 20, 80, 30)), lines[1]]},
        ), {})
        duplicate = deepcopy(review)
        duplicate["regions"].append(duplicate["regions"][0])
        self.assertEqual(reviewed_scan_regions(pdf, duplicate, {1: lines}), {})
        review["schemaVersion"] = "1.1.0"
        self.assertEqual(reviewed_scan_regions(pdf, review, {1: lines}), {})
        scope = {
            "test": "LOW_TEMPERATURE", "attempt": "INITIAL",
            "operatingMode": "NON_OPERATING", "finding": "EXPOSURE",
        }
        review["regions"][0]["temperatureScope"] = scope
        self.assertEqual(
            reviewed_scan_regions(pdf, review, {1: lines}),
            {1: [("lowered to -4°F and stabilized", (10, 20, 80, 43), scope)]},
        )
        scope["attempt"] = "UNKNOWN"
        self.assertEqual(reviewed_scan_regions(pdf, review, {1: lines}), {})

    def test_failed_review_cannot_store_a_partial_review_revision(self):
        fixture = Path(__file__).resolve().parents[1] / "fixtures" / "stage-8" / "golden.pdf"
        with patch("pdf_scan_ocr.recognize_pdf_scan_pages", return_value={}):
            with self.assertRaisesRegex(ValidationOverflow, "does not match the scan regions"):
                pdf_blocks(fixture.read_bytes(), scan_ocr=True, scan_review={"schemaVersion": "1.0.0"})

    def test_temperature_candidates_keep_unapproved_units_out_of_review_regions(self):
        pdf = b"test scan"
        pages = {1: [
            ("10.1 h Temperature - -l", (18, 10, 180, 20)),
            ("b. Test", (30, 24, 120, 34)),
            ("chamber temperature was then raised to +160°R, and experiment power was", (20, 40, 400, 50)),
            ("applied. Relative humidity was maintained at 15%.", (20, 55, 350, 65)),
        ], 2: [
            ("10.3 High Temperature - Attempt No. 2", (18, 10, 220, 20)),
            ("chamber temperature was raised to +160°F in one hour. Power was applied", (20, 30, 400, 40)),
            ("margin", (1, 42, 4, 52)),
            ("and the experiment operated for 20 hours.", (20, 45, 270, 55)),
        ]}
        result = temperature_review_candidates(pdf, pages)
        blocked, ready = result["candidates"]
        self.assertEqual(blocked["issues"], ["UNRESOLVED_TEST_OR_ATTEMPT", "UNRESOLVED_UNIT"])
        self.assertIsNone(blocked["reviewRegion"])
        self.assertIn("+160°R", blocked["ocrText"])
        self.assertEqual(ready["anchors"], {"testHeadingLine": 0, "environmentHeadingLine": None, "powerLines": [1, 3]})
        self.assertEqual(ready["scope"], {
            "test": "HIGH_TEMPERATURE", "attempt": "RETEST", "operatingMode": "OPERATING", "finding": "EXPOSURE",
        })
        self.assertEqual(reviewed_scan_regions(pdf, result, pages), {})
        approved = {"schemaVersion": "1.1.0", "pdfSha256": result["pdfSha256"], "regions": [ready["reviewRegion"]]}
        self.assertEqual(reviewed_scan_regions(pdf, approved, pages), {
            2: [("chamber temperature was raised to +160°F", pages[2][1][1], ready["scope"])],
        })

    def test_temperature_candidates_do_not_carry_scope_across_damage_or_pages(self):
        rows = [
            ("Non-Operating Environmental Tests", (20, 10, 240, 20)),
            ("Low Temperature Test", (20, 25, 240, 35)),
            ("chamber temperature was lowered to -4°F", (20, 40, 320, 50)),
            ("10.2 Tigh Temperature - Attemp", (20, 55, 240, 65)),
            ("chamber temperature was raised to 140°F", (20, 70, 320, 80)),
        ]
        first, damaged, different_page = temperature_review_candidates(b"test scan", {1: rows, 2: [rows[2]]})["candidates"]
        self.assertEqual(first["scope"]["operatingMode"], "NON_OPERATING")
        self.assertEqual(first["scope"]["attempt"], "INITIAL")
        self.assertIsNotNone(first["reviewRegion"])
        self.assertEqual(damaged["issues"], ["UNRESOLVED_TEST_OR_ATTEMPT"])
        self.assertEqual(different_page["issues"], ["UNRESOLVED_TEST_OR_ATTEMPT", "UNRESOLVED_OPERATING_MODE"])

    def test_temperature_candidates_withhold_conflicting_context_or_quantity(self):
        rows = [
            ("Non-Operating Environmental Tests", (20, 10, 240, 20)),
            ("Low Temperature Test", (20, 25, 240, 35)),
            ("chamber temperature was raised to 120°F, and experiment power was applied.", (20, 40, 420, 50)),
            ("chamber temperature was lowered to -4°F or -5°F.", (20, 65, 420, 75)),
        ]
        mode, quantity = temperature_review_candidates(b"test scan", {1: rows})["candidates"]
        self.assertEqual(mode["issues"], ["CONFLICTING_OPERATING_MODE", "CONFLICTING_TEST_DIRECTION"])
        self.assertEqual(quantity["issues"], ["MULTIPLE_QUANTITIES_ON_LINE"])
        self.assertIsNone(mode["reviewRegion"])
        self.assertIsNone(quantity["reviewRegion"])

    def test_line_crop_uses_the_page_coordinates_and_excludes_neighbors(self):
        rows = [
            ("previous", (10, 1, 50, 9)), ("line", (10, 10, 50, 20)), ("next", (10, 21, 50, 25)),
            ("side note", (70, 11, 80, 16)),
        ]
        self.assertEqual(line_crop_pixels(rows, 1, (300, 300)), (0, 29, 186, 61))
        rows.append(("overlapping", (30, 19, 50, 21)))
        self.assertIsNone(line_crop_pixels(rows, 1, (300, 300)))

    def test_reread_compares_value_unit_approximation_and_attempt(self):
        measurement = "chamber temperature was lowered to "
        self.assertEqual(compare_reread(measurement + "−4°F", measurement + "-4.0 °F", heading=False), "AGREES")
        self.assertEqual(compare_reread(measurement + "−4°F", measurement + "4°F", heading=False), "DISAGREES")
        self.assertEqual(compare_reread(measurement + "~-4°F", measurement + "-4°F", heading=False), "DISAGREES")
        self.assertEqual(compare_reread(measurement + "-4°R", measurement + "-4°F", heading=False), "DISAGREES")
        self.assertEqual(compare_reread(measurement + "-4°F", measurement + "-4°", heading=False), "UNRESOLVED")
        self.assertEqual(compare_reread("Low Temperature Test", "Low Temperature - Attempt No. 2", heading=True), "DISAGREES")

    def test_reread_disagreement_or_failure_never_creates_a_review_region(self):
        pdf = b"same scan bytes"
        heading = (20, 24, 220, 34)
        measurement = (20, 40, 400, 50)
        exposure = "chamber temperature was raised to 140°F"
        pages = {1: [("Non-Operating Environmental Tests", (20, 8, 200, 18)),
                     ("High Temperature Test", heading), (exposure, measurement)]}
        for secondary, expected in [
            ({(1, 1): ("High Temperature Test", heading), (1, 2): (exposure, measurement)}, None),
            ({(1, 1): ("High Temperature Test", heading), (1, 2): (exposure.replace("°F", "°C"), measurement)},
             "OCR_REREAD_DISAGREEMENT"),
            ({}, "OCR_REREAD_INCOMPLETE"),
        ]:
            result = temperature_review_candidates(pdf, pages)
            with patch("pdf_scan_review_candidates.reread_scan_lines", return_value=secondary):
                add_candidate_rereads(pdf, pages, result)
            candidate = result["candidates"][0]
            self.assertEqual(candidate["issues"], [expected] if expected else [])
            self.assertEqual(candidate["reviewRegion"] is None, expected is not None)
            self.assertEqual(reviewed_scan_regions(pdf, result, pages), {})

        pages[1][1] = ("10.1 h Temperature - -l", heading)
        result = temperature_review_candidates(pdf, pages)
        with patch("pdf_scan_review_candidates.reread_scan_lines", return_value={
            (1, 1): ("10.1 High Temperature - Attempt No. 1", heading), (1, 2): (exposure, measurement),
        }):
            add_candidate_rereads(pdf, pages, result)
        candidate = result["candidates"][0]
        self.assertEqual(candidate["reread"]["heading"]["status"], "UNRESOLVED")
        self.assertEqual(candidate["reread"]["heading"]["primaryBoxPt"], heading)
        self.assertIsNone(candidate["reviewRegion"])

    def test_continued_scope_requires_matching_printed_pages_and_an_open_test(self):
        def rows(*lines):
            return [(line, (20, 10 + i * 20, 400, 20 + i * 20)) for i, line in enumerate(lines)]

        earlier = ["Page No. 8 of 12", "Test Report No. SYN-THERM-01", "Non-Operating Environmental Tests",
                   "Low Temperature Test"]
        later = ["Page No. 9 of 12", "Test Report No. SYN-THERM-01", "Non-Operating Environmental Tests (Continued)",
                 "The chamber temperature was lowered to 12°F."]
        pdf = b"two pages of a single report"
        result = temperature_review_candidates(pdf, {1: rows(*earlier), 2: rows(*later)})
        candidate = result["candidates"][0]
        self.assertEqual(candidate["scope"]["test"], "LOW_TEMPERATURE")
        self.assertEqual(candidate["scope"]["attempt"], "INITIAL")
        self.assertIsNone(candidate["anchors"]["testHeadingLine"])
        self.assertEqual(candidate["pageContinuation"]["printedPages"], [8, 9])
        self.assertEqual(candidate["pageContinuation"]["heading"]["page"], 1)
        self.assertEqual(candidate["region"]["page"], 2)

        counterexamples = {
            "different report": {1: rows(*earlier), 2: rows(later[0], "Test Report No. SYN-OTHER-01", *later[2:])},
            "gap in printed pages": {1: rows(*earlier), 2: rows("Page No. 10 of 12", *later[1:])},
            "different total": {1: rows(*earlier), 2: rows("Page No. 9 of 13", *later[1:])},
            "missing intermediate PDF page": {1: rows(*earlier), 3: rows(*later)},
            "duplicate page header": {1: rows(*earlier), 2: rows(later[0], *later)},
            "late header": {1: rows(*earlier), 2: rows(*later[2:], *later[:2])},
            "continuation marker absent": {1: rows(*earlier), 2: rows(*later[:2], earlier[2], later[3])},
            "operating mode changed": {1: rows(*earlier), 2: rows(*later[:2], "Operating Environmental Tests (Continued)", later[3])},
            "previous test ended": {1: rows(*earlier, "This anomaly required testing to be repeated."), 2: rows(*later)},
            "other test title": {1: rows(*earlier), 2: rows(*later[:3], "Vibration Test", later[3])},
            "damaged test title": {1: rows(*earlier), 2: rows(*later[:3], "Tigh Temperature Test", later[3])},
        }
        for name, pages in counterexamples.items():
            with self.subTest(name=name):
                candidate = temperature_review_candidates(pdf, pages)["candidates"][0]
                self.assertNotIn("pageContinuation", candidate)
                self.assertIsNone(candidate["reviewRegion"])

    def test_a_new_title_replaces_carried_scope_and_carry_stops_after_one_page(self):
        def rows(*lines):
            return [(line, (20, 10 + i * 20, 400, 20 + i * 20)) for i, line in enumerate(lines)]

        report, mode = "Test Report No. SYN-THERM-01", "Non-Operating Environmental Tests"
        continued = mode + " (Continued)"
        low = "The chamber temperature was lowered to 12°F."
        high = "The chamber temperature was raised to 140°F."
        first = rows("Page No. 8 of 12", report, mode, "Low Temperature Test")
        second = rows("Page No. 9 of 12", report, continued, low, "High Temperature Test", high)
        carried, new = temperature_review_candidates(b"scan", {1: first, 2: second})["candidates"]
        self.assertIn("pageContinuation", carried)
        self.assertEqual(new["scope"]["test"], "HIGH_TEMPERATURE")
        self.assertNotIn("pageContinuation", new)
        third = rows("Page No. 10 of 12", report, continued, low)
        _, held = temperature_review_candidates(b"scan", {1: first, 2: second[:4], 3: third})["candidates"]
        self.assertNotIn("pageContinuation", held)
        self.assertIsNone(held["reviewRegion"])

    def test_continued_title_is_reread_on_its_original_page_even_when_quantity_differs(self):
        box = (20, 10, 400, 20)
        title, low = "Low Temperature Test", "The chamber temperature was lowered to 12°F."
        report, mode = "Test Report No. SYN-THERM-01", "Non-Operating Environmental Tests"
        texts = [["Page No. 8 of 12", report, mode, title],
                 ["Page No. 9 of 12", report, mode + " (Continued)", low]]
        pages = {page: [(text, (box[0], box[1] + i * 20, box[2], box[3] + i * 20))
                        for i, text in enumerate(lines)] for page, lines in enumerate(texts, 1)}
        result = temperature_review_candidates(b"scan", pages)
        with patch("pdf_scan_review_candidates.reread_scan_lines", return_value={
            (1, 3): (title, box), (2, 3): (low.replace("12°F", "72°F"), box),
        }) as reread:
            add_candidate_rereads(b"scan", pages, result)
        reread.assert_called_once_with(b"scan", pages, {(1, 3), (2, 3)})
        candidate = result["candidates"][0]
        self.assertEqual(candidate["reread"]["heading"]["page"], 1)
        self.assertEqual(candidate["reread"]["heading"]["status"], "AGREES")
        self.assertEqual(candidate["reread"]["measurement"]["status"], "DISAGREES")
        self.assertIsNone(candidate["reviewRegion"])
