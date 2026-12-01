"""Propose bounded, source-located temperature regions for operator review."""
from __future__ import annotations

import argparse
from decimal import Decimal
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import sys
from typing import Any

from pdf_scan_continuation import ReportPage, scan_report_page
from pdf_scan_ocr import Box, OcrLines, recognize_pdf_scan_pages
from pdf_scan_reread import reread_scan_lines
from pdf_scan_review import MAX_REGIONS, ocr_line_digest


TEMPERATURE_HEADING = re.compile(
    r"(?:\d+(?:\.\d+)+\s+)?(high|low) temperature(?: test)?"
    r"(?:\s*[-–]\s*attempt\s+(?:no\.\s*)?(\d+))?", re.I,
)
ENVIRONMENT_HEADING = re.compile(r"(non[- ]operating|operating) environmental tests( \(continued\))?", re.I)
OTHER_TEST_HEADING = re.compile(r"(?:[a-z]+[ -]){1,5}test", re.I)
UNREADABLE_TEMPERATURE_HEADING = re.compile(r"\d+(?:\.\d+)+\s+.{0,30}\btemperature\b.{0,30}", re.I)
CHAMBER_EXPOSURE = re.compile(r"\bchamber temperature was (?:then )?(raised|lowered) to\s+", re.I)
QUANTITY = re.compile(r"(~?[+−-]?\d+(?:\.\d+)?)\s*°\s*([A-Za-z])(?=\s|[.,;)]|$)")
POWER_DURING_EXPOSURE = re.compile(
    r",\s+and (?:experiment|equipment) power was applied\b|"
    r"\.\s*power was applied and the (?:experiment|equipment) operated\b", re.I,
)
TEST_SUBSECTION = re.compile(r"[a-z]\.\s+(results|test equipment|test)", re.I)
SECTION_ENDED = re.compile(
    r"^summary of findings\b|\b(?:upon (?:test completion|completion of the)|successfully completed|"
    r"required testing to be repeated)\b", re.I,
)


def adjacent_rows(left: Box, right: Box) -> bool:
    line_height = left[3] - left[1]
    return 0 <= right[1] - left[3] <= max(5, line_height)


def temperature_heading(text: str) -> tuple[str, str | None] | None:
    if match := TEMPERATURE_HEADING.fullmatch(text):
        attempt = {None: "INITIAL", "1": "INITIAL", "2": "RETEST"}.get(match[2])
        return match[1].upper() + "_TEMPERATURE", attempt
    return None


def page_evidence(pages: OcrLines, page: int, line: int) -> dict[str, Any]:
    text, box = pages[page][line]
    return {"page": page, "line": line, "text": text, "boxPt": box}


def continuation_evidence(
    pages: OcrLines, before: ReportPage, current: ReportPage, heading: int, marker: int,
) -> dict[str, Any]:
    return {
        "reportId": current.report_id, "printedPages": [before.number, current.number],
        "heading": page_evidence(pages, before.upload_page, heading),
        "continued": page_evidence(pages, current.upload_page, marker),
        "pageHeaders": [
            page_evidence(pages, item.upload_page, line)
            for item in (before, current) for line in (item.report_line, item.number_line)
        ],
    }


def temperature_review_candidates(
    data: bytes, pages: dict[int, list[tuple[str, Box]]],
) -> dict[str, Any]:
    candidates = []
    previous_page = None
    previous_scope = None
    for page, lines in sorted(pages.items()):
        report_page = scan_report_page(page, lines)
        eligible = previous_scope if report_page and previous_page and report_page.follows(previous_page) else None
        heading = None
        linked_heading = None
        unreadable_heading = None
        environment = None
        in_exposure = True
        ordered = sorted(enumerate(lines), key=lambda indexed: (indexed[1][1][1], indexed[1][1][0]))
        for position, (index, (text, box)) in enumerate(ordered):
            if match := ENVIRONMENT_HEADING.fullmatch(text):
                mode = "NON_OPERATING" if match[1].lower().startswith("non") else "OPERATING"
                environment = (mode, index)
                heading = None
                linked_heading = None
                if eligible and match[2] and eligible[0] == mode and report_page and previous_page:
                    # Both report headers must precede the continuation marker on this page.
                    if all(lines[header][1][3] <= box[1] for header in (report_page.report_line, report_page.number_line)):
                        _, heading = eligible
                        linked_heading = continuation_evidence(pages, previous_page, report_page, heading[2], index)
                eligible = None
                unreadable_heading = None
                in_exposure = True
            elif parsed_heading := temperature_heading(text):
                heading = (*parsed_heading, index)
                linked_heading = None
                eligible = None
                unreadable_heading = None
                in_exposure = True
            elif match := TEST_SUBSECTION.fullmatch(text):
                in_exposure = match[1].lower() == "test"
                eligible = None
            elif UNREADABLE_TEMPERATURE_HEADING.fullmatch(text) or OTHER_TEST_HEADING.fullmatch(text):
                heading = None
                linked_heading = None
                eligible = None
                unreadable_heading = index if re.search(r"\btemperature\b", text, re.I) else None
                in_exposure = True
            elif SECTION_ENDED.search(text):
                heading = None
                linked_heading = None
                eligible = None

            measurement = CHAMBER_EXPOSURE.search(text) if in_exposure else None
            if measurement is None:
                continue
            quantity_text = text[measurement.end():]
            quantity = QUANTITY.match(quantity_text)
            power_lines = []
            if POWER_DURING_EXPOSURE.search(quantity_text):
                power_lines = [index]
            elif continuation := next(
                ((other_index, row) for other_index, row in ordered[position + 1:]
                 if abs(row[1][0] - box[0]) <= 24 and row[1][2] > box[0]), None,
            ):
                next_index, (next_text, next_box) = continuation
                if adjacent_rows(box, next_box) and POWER_DURING_EXPOSURE.search(quantity_text + " " + next_text):
                    power_lines = [index, next_index]
            test, attempt, heading_index = heading or (None, None, None)
            mode, mode_anchor = environment or (None, None)
            issues = []
            if power_lines:
                if mode == "NON_OPERATING":
                    issues.append("CONFLICTING_OPERATING_MODE")
                    mode = None
                else:
                    mode = "OPERATING"
            if test is None or attempt is None:
                issues.append("UNRESOLVED_TEST_OR_ATTEMPT")
            elif (test == "HIGH_TEMPERATURE") != (measurement[1].lower() == "raised"):
                issues.append("CONFLICTING_TEST_DIRECTION")
            if mode is None and not power_lines:
                issues.append("UNRESOLVED_OPERATING_MODE")
            if quantity is None or quantity[2] not in {"C", "F"}:
                issues.append("UNRESOLVED_UNIT")
            elif quantity[1].startswith("~"):
                issues.append("APPROXIMATE_OR_UNCERTAIN_VALUE")
            elif len(QUANTITY.findall(quantity_text)) != 1:
                issues.append("MULTIPLE_QUANTITIES_ON_LINE")
            scope = {"test": test, "attempt": attempt, "operatingMode": mode, "finding": "EXPOSURE"}
            region = {
                "page": page, "firstLine": index, "lineCount": 1,
                "ocrLinesSha256": ocr_line_digest([lines[index]]),
            }
            raw_quote = text[measurement.start():measurement.end() + quantity.end()] if quantity else text
            local_heading = None if linked_heading else heading_index
            anchors = {"testHeadingLine": local_heading, "environmentHeadingLine": mode_anchor,
                       "powerLines": power_lines}
            anchor_indices = {local_heading, mode_anchor, *power_lines} - {None}
            candidates.append({
                "region": region, "boxPt": box, "ocrText": raw_quote, "scope": scope,
                "anchors": anchors, "anchorRows": [
                    {"line": offset, "text": lines[offset][0], "boxPt": lines[offset][1]}
                    for offset in sorted(anchor_indices)
                ],
                "unreadableHeadingLine": unreadable_heading,
                "issues": issues,
                "reviewRegion": None if issues else {
                    **region, "transcription": raw_quote, "temperatureScope": scope,
                },
            })
            if linked_heading:
                candidates[-1]["pageContinuation"] = linked_heading

        previous_scope = None
        if report_page and heading and heading[1] and environment and in_exposure and linked_heading is None:
            if all(lines[header][1][3] <= lines[environment[1]][1][1]
                   for header in (report_page.report_line, report_page.number_line)):
                previous_scope = (environment[0], heading)
        previous_page = report_page

    if len(candidates) > MAX_REGIONS:
        return {"schemaVersion": "temperature-review-candidates.v1", "pdfSha256": sha256(data).hexdigest(),
                "status": "CANDIDATE_LIMIT_EXCEEDED", "candidates": []}
    return {"schemaVersion": "temperature-review-candidates.v1", "pdfSha256": sha256(data).hexdigest(),
            "status": "VISUAL_REVIEW_REQUIRED" if candidates else "NO_CANDIDATES", "candidates": candidates}


def measurement_reading(text: str) -> tuple[Decimal, str, bool] | None:
    if not (exposure := CHAMBER_EXPOSURE.search(text)):
        return None
    tail = text[exposure.end():]
    if (quantity := QUANTITY.match(tail)) and len(QUANTITY.findall(tail)) == 1:
        value, unit = quantity.groups()
        return Decimal(value.removeprefix("~").replace("−", "-")), unit, value.startswith("~")
    return None


def compare_reread(primary: str, secondary: str | None, *, heading: bool) -> str:
    if secondary is None:
        return "UNAVAILABLE"
    if heading:
        first, second = temperature_heading(primary), temperature_heading(secondary)
        if first is None or second is None or first[1] is None or second[1] is None:
            return "UNRESOLVED"
    else:
        first, second = measurement_reading(primary), measurement_reading(secondary)
        if first is None or second is None:
            return "UNRESOLVED"
    return "AGREES" if first == second else "DISAGREES"


def add_candidate_rereads(data: bytes, pages: OcrLines, output: dict[str, Any]) -> None:
    rows_by_candidate = []
    for candidate in output["candidates"]:
        region, anchors = candidate["region"], candidate["anchors"]
        heading = anchors["testHeadingLine"]
        if heading is None:
            heading = candidate["unreadableHeadingLine"]
        page = region["page"]
        heading_location = (page, heading) if heading is not None else None
        if continuation := candidate.get("pageContinuation"):
            heading_location = (continuation["heading"]["page"], continuation["heading"]["line"])
        rows_by_candidate.append(((page, region["firstLine"]), heading_location))
    targets = {location for pair in rows_by_candidate for location in pair if location is not None}
    secondary = reread_scan_lines(data, pages, targets)
    for candidate, (measurement, heading) in zip(output["candidates"], rows_by_candidate):
        comparisons = {}
        for kind, location in (("measurement", measurement), ("heading", heading)):
            if location is None:
                comparisons[kind] = {"status": "NO_REGION"}
                continue
            page, index = location
            first_text, first_box = pages[page][index]
            second_text, crop = secondary.get(location, (None, None))
            comparisons[kind] = {
                "line": index, "primaryBoxPt": first_box, "cropBoxPt": crop,
                "primaryText": first_text, "secondaryText": second_text,
                "status": compare_reread(first_text, second_text, heading=kind == "heading"),
            }
            if page != measurement[0]:
                comparisons[kind]["page"] = page
        candidate["reread"] = comparisons
        statuses = {comparison["status"] for comparison in comparisons.values()}
        if statuses != {"AGREES"}:
            issue = "OCR_REREAD_DISAGREEMENT" if "DISAGREES" in statuses else "OCR_REREAD_INCOMPLETE"
            candidate["issues"].append(issue)
            candidate["reviewRegion"] = None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--reread", action="store_true", help="compare candidate rows with a second, cropped OCR pass")
    args = parser.parse_args()
    import pdfplumber
    from worker import MAX_RAW_BYTES

    with args.pdf.open("rb") as file:
        data = file.read(MAX_RAW_BYTES + 1)
    if len(data) > MAX_RAW_BYTES:
        parser.error("PDF exceeds the document worker's input byte limit")
    with pdfplumber.open(io.BytesIO(data)) as document:
        if b"/Encrypt" in data or document.metadata.get("Encrypted") is True:
            parser.error("encrypted PDF")
        pages = recognize_pdf_scan_pages(data, document.pages)
        output = temperature_review_candidates(data, pages)
    if args.reread:
        add_candidate_rereads(data, pages, output)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(output, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
