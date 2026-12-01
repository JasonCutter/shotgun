"""Read selected rows again from the same scan using isolated line images."""
from __future__ import annotations

import io
import math
import subprocess

from pdf_scan_ocr import (
    Box, MAX_RASTER_PIXELS, OCR_SCALE, OcrLines, ocr_installation, ocr_lines, run_tesseract,
)
from pdf_scan_review import MAX_REGIONS


def line_crop_pixels(
    rows: list[tuple[str, Box]], index: int, size: tuple[int, int],
) -> tuple[int, int, int, int] | None:
    left, top, right, bottom = rows[index][1]
    crop_top, crop_bottom = top - 2, bottom + 2
    crop_left, crop_right = left - 12, right + 12
    # Limit vertical padding to available space in the same horizontal band.
    for other, (_, (x0, y0, x1, y1)) in enumerate(rows):
        if other == index or x0 >= crop_right or x1 <= crop_left:
            continue
        if y1 <= top:
            crop_top = max(crop_top, (y1 + top) / 2)
        elif y0 >= bottom:
            crop_bottom = min(crop_bottom, (y0 + bottom) / 2)
        elif max(y0, crop_top) < min(y1, crop_bottom):
            return None
    return (
        max(0, math.floor(crop_left * OCR_SCALE)), max(0, math.ceil(crop_top * OCR_SCALE)),
        min(size[0], math.ceil(crop_right * OCR_SCALE)), min(size[1], math.floor(crop_bottom * OCR_SCALE)),
    )


def reread_scan_lines(
    data: bytes, pages: OcrLines, targets: set[tuple[int, int]],
) -> dict[tuple[int, int], tuple[str | None, Box]]:
    installation = ocr_installation()
    if not targets or len(targets) > 2 * MAX_REGIONS or installation is None:
        return {}
    import pypdfium2
    from PIL import Image

    result = {}
    with pypdfium2.PdfDocument(data) as document:
        for page_number in sorted({page for page, _ in targets}):
            page = document[page_number - 1]
            try:
                try:
                    bitmap = page.render(scale=OCR_SCALE, grayscale=True)
                except pypdfium2.PdfiumError:
                    continue
                try:
                    with bitmap.to_pil() as image:
                        for _, index in sorted(target for target in targets if target[0] == page_number):
                            clip = line_crop_pixels(pages[page_number], index, image.size)
                            if clip is None:
                                continue
                            width, height = (clip[2] - clip[0]) * 2, (clip[3] - clip[1]) * 2
                            if width <= 0 or height <= 0 or width * height > MAX_RASTER_PIXELS:
                                continue
                            with image.crop(clip) as row, row.resize((width, height), Image.Resampling.LANCZOS) as scaled:
                                png = io.BytesIO()
                                scaled.save(png, format="PNG")
                            try:
                                tsv = run_tesseract(png.getvalue(), installation, scale=2 * OCR_SCALE, segmentation=7)
                                recognized = ocr_lines(tsv, width, height)
                            except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
                                recognized = []
                            result[page_number, index] = (
                                recognized[0][0] if len(recognized) == 1 else None,
                                (clip[0] / OCR_SCALE, clip[1] / OCR_SCALE, clip[2] / OCR_SCALE, clip[3] / OCR_SCALE),
                            )
                finally:
                    bitmap.close()
            finally:
                page.close()
    return result
