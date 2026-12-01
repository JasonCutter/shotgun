"""Identify adjacent printed pages of a single scan report."""
from __future__ import annotations

from dataclasses import dataclass
import re

from pdf_scan_ocr import Box


REPORT_ID = re.compile(r"Test Report No\.\s+([A-Z0-9]+(?:[.-][A-Z0-9]+)+)", re.I)
PRINTED_PAGE = re.compile(r"Page No\.\s+([1-9]\d{0,3}) of ([1-9]\d{0,3})", re.I)


@dataclass(frozen=True)
class ReportPage:
    upload_page: int
    report_id: str
    number: int
    total: int
    report_line: int
    number_line: int

    def follows(self, previous: ReportPage) -> bool:
        return (
            self.upload_page == previous.upload_page + 1
            and self.report_id == previous.report_id
            and self.total == previous.total
            and self.number == previous.number + 1
        )


def scan_report_page(page: int, rows: list[tuple[str, Box]]) -> ReportPage | None:
    identifiers = []
    numbers = []
    for index, (text, _) in enumerate(rows):
        if match := REPORT_ID.fullmatch(text):
            identifiers.append((match[1].upper(), index))
        elif match := PRINTED_PAGE.fullmatch(text):
            numbers.append((int(match[1]), int(match[2]), index))
    if len(identifiers) != 1 or len(numbers) != 1:
        return None
    report_id, report_line = identifiers[0]
    number, total, number_line = numbers[0]
    if number > total:
        return None
    return ReportPage(page, report_id, number, total, report_line, number_line)
