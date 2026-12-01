"""Optional bounded recognition of raster pages. Results are annotations."""
from __future__ import annotations

import csv
import io
import math
import os
from pathlib import Path
import subprocess
from typing import Any


MAX_OCR_DOCUMENT_PAGES = 8
MAX_OCR_SCAN_PAGES = 3
MAX_RASTER_PIXELS = 6_000_000
MAX_OCR_LINES = 150
MAX_OCR_OUTPUT_BYTES = 256 * 1024
OCR_SCALE = 3

Box = tuple[float, float, float, float]
OcrLines = dict[int, list[tuple[str, Box]]]


def ocr_installation() -> tuple[Path, Path] | None:
    executable = Path(os.environ.get("SHOTGUN_PDF_OCR_EXECUTABLE", ""))
    language_data = Path(os.environ.get("SHOTGUN_PDF_OCR_DATA_DIR", ""))
    if executable.is_absolute() and language_data.is_absolute():
        return executable, language_data
    return None


def run_tesseract(png: bytes, installation: tuple[Path, Path], *, scale: int, segmentation: int) -> str:
    executable, language_data = installation
    completed = subprocess.run(
        [str(executable), "stdin", "stdout", "--tessdata-dir", str(language_data),
         "-l", "eng", "--dpi", str(72 * scale), "--psm", str(segmentation),
         "-c", "tessedit_create_tsv=1"],
        input=png, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        env={
            **{key: os.environ[key] for key in ("SystemRoot", "WINDIR") if key in os.environ},
            "OMP_THREAD_LIMIT": "1",
        },
        check=True, timeout=6,
    )
    if len(completed.stdout) > MAX_OCR_OUTPUT_BYTES:
        raise ValueError("OCR output exceeded the byte limit")
    return completed.stdout.decode("utf-8")


def scan_region(page: Any) -> Box | None:
    """Require one large raster region without an existing text layer inside it."""
    if page.rotation != 0 or page.mediabox != page.cropbox or page.bbox[:2] != (0, 0):
        return None
    candidates = [
        (float(img["x0"]), float(img["top"]), float(img["x1"]), float(img["bottom"]))
        for img in page.images
        if 0 <= img["x0"] < img["x1"] <= page.width
        and 0 <= img["top"] < img["bottom"] <= page.height
        and (img["x1"] - img["x0"]) * (img["bottom"] - img["top"]) >= page.width * page.height * 0.65
    ]
    if len(candidates) != 1:
        return None
    left, top, right, bottom = candidates[0]
    if any(
        char["text"].strip()
        and char["x0"] < right and char["x1"] > left
        and char["top"] < bottom and char["bottom"] > top
        for char in page.chars
    ):
        return None
    return candidates[0]


def ocr_lines(tsv: str, width: int, height: int) -> list[tuple[str, Box]]:
    lines: dict[tuple[str, str, str], list[tuple[str, Box]]] = {}
    for row in csv.DictReader(io.StringIO(tsv), delimiter="\t", quoting=csv.QUOTE_NONE):
        if row.get("level") != "5" or not (text := (row.get("text") or "").strip()):
            continue
        left, top, word_width, word_height = (
            int(row[key]) for key in ("left", "top", "width", "height")
        )
        right, bottom = left + word_width, top + word_height
        if not (0 <= left < right <= width and 0 <= top < bottom <= height):
            return []
        key = (row["block_num"], row["par_num"], row["line_num"])
        lines.setdefault(key, []).append((text, (left, top, right, bottom)))
    if len(lines) > MAX_OCR_LINES:
        return []
    return [
        (
            " ".join(text for text, _ in words),
            (
                min(box[0] for _, box in words), min(box[1] for _, box in words),
                max(box[2] for _, box in words), max(box[3] for _, box in words),
            ),
        )
        for words in lines.values()
    ]


def recognize_pdf_scan_pages(data: bytes, pages: list[Any]) -> OcrLines:
    if len(pages) > MAX_OCR_DOCUMENT_PAGES:
        return {}
    installation = ocr_installation()
    if installation is None:
        return {}
    regions = {
        index: region
        for index, page in enumerate(pages)
        if (region := scan_region(page)) is not None
    }
    if not regions or len(regions) > MAX_OCR_SCAN_PAGES:
        return {}

    import pypdfium2

    results = {}
    try:
        with pypdfium2.PdfDocument(data) as document:
            for index, (left, top, right, bottom) in regions.items():
                page = document[index]
                try:
                    width, height = page.get_size()
                    if (width, height) != (pages[index].width, pages[index].height):
                        return {}
                    if math.ceil(width * OCR_SCALE) * math.ceil(height * OCR_SCALE) > MAX_RASTER_PIXELS:
                        return {}
                    crop = (
                        math.floor(left * OCR_SCALE), math.floor(top * OCR_SCALE),
                        math.ceil(right * OCR_SCALE), math.ceil(bottom * OCR_SCALE),
                    )
                    bitmap = page.render(scale=OCR_SCALE, grayscale=True)
                    try:
                        with bitmap.to_pil().crop(crop) as image:
                            png = io.BytesIO()
                            image.save(png, format="PNG")
                            size = image.size
                    finally:
                        bitmap.close()
                finally:
                    page.close()

                tsv = run_tesseract(png.getvalue(), installation, scale=OCR_SCALE, segmentation=3)
                lines = ocr_lines(tsv, *size)
                results[index + 1] = [
                    (text, (
                        (crop[0] + x0) / OCR_SCALE, (crop[1] + y0) / OCR_SCALE,
                        (crop[0] + x1) / OCR_SCALE, (crop[1] + y1) / OCR_SCALE,
                    ))
                    for text, (x0, y0, x1, y1) in lines
                ]
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError, pypdfium2.PdfiumError):
        return {}
    return results
