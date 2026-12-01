"""Bind an operator's visual transcription to exact bytes and live OCR regions."""
from __future__ import annotations

from hashlib import sha256
import json
import re
from typing import Any

from pdf_scan_ocr import Box


SHA256 = re.compile(r"[0-9a-f]{64}")
MAX_REGIONS = 12
MAX_LINES = 16
MAX_TRANSCRIPTION_CHARS = 1600
TEMPERATURE_SCOPE = {
    "test": {"LOW_TEMPERATURE", "HIGH_TEMPERATURE"},
    "attempt": {"INITIAL", "RETEST"},
    "operatingMode": {"OPERATING", "NON_OPERATING"},
    "finding": {"EXPOSURE", "COMPLETION"},
}


def ocr_line_digest(lines: list[tuple[str, Box]]) -> str:
    wire = json.dumps(lines, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return sha256(wire).hexdigest()


def reviewed_scan_regions(
    data: bytes,
    review: Any,
    pages: dict[int, list[tuple[str, Box]]],
) -> dict[int, list[tuple[str, Box, dict[str, str] | None]]]:
    if (
        not pages or not isinstance(review, dict)
        or set(review) != {"schemaVersion", "pdfSha256", "regions"}
        or review["schemaVersion"] not in ("1.0.0", "1.1.0")
        or review["pdfSha256"] != sha256(data).hexdigest()
        or not isinstance(review["regions"], list)
        or not 1 <= len(review["regions"]) <= MAX_REGIONS
    ):
        return {}
    scoped = review["schemaVersion"] == "1.1.0"
    region_fields = {"page", "firstLine", "lineCount", "ocrLinesSha256", "transcription"}
    if scoped:
        region_fields.add("temperatureScope")
    result: dict[int, list[tuple[str, Box, dict[str, str] | None]]] = {}
    used_lines: set[tuple[int, int]] = set()
    for region in review["regions"]:
        if not isinstance(region, dict) or set(region) != region_fields:
            return {}
        page, start, count = region["page"], region["firstLine"], region["lineCount"]
        digest, transcription = region["ocrLinesSha256"], region["transcription"]
        scope = region.get("temperatureScope")
        if scoped and (
            not isinstance(scope, dict) or set(scope) != TEMPERATURE_SCOPE.keys()
            or any(not isinstance(scope[key], str) or scope[key] not in values
                   for key, values in TEMPERATURE_SCOPE.items())
        ):
            return {}
        if (
            type(page) is not int or type(start) is not int or type(count) is not int
            or page not in pages or start < 0 or not 1 <= count <= MAX_LINES
            or start + count > len(pages[page])
            or not isinstance(digest, str) or SHA256.fullmatch(digest) is None
            or not isinstance(transcription, str)
            or not 1 <= len(transcription) <= MAX_TRANSCRIPTION_CHARS
            or transcription != " ".join(transcription.split())
            or any(ord(char) < 32 or char in "\ufffd\x7f" for char in transcription)
        ):
            return {}
        offsets = {(page, index) for index in range(start, start + count)}
        lines = pages[page][start:start + count]
        # Hash both OCR words and coordinates so an installed reader with
        # changed layout cannot move an approved quote to a different area.
        if offsets & used_lines or ocr_line_digest(lines) != digest:
            return {}
        used_lines.update(offsets)
        boxes = [box for _, box in lines]
        if any(next_box[1] < box[1] for box, next_box in zip(boxes, boxes[1:])):
            return {}
        result.setdefault(page, []).append((transcription, (
            min(box[0] for box in boxes), min(box[1] for box in boxes),
            max(box[2] for box in boxes), max(box[3] for box in boxes),
        ), scope))
    return result
