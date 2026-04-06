import logging
import os
import uuid
from io import BytesIO
from pathlib import Path

import httpx
from fastapi import UploadFile
from PIL import Image, ImageOps

from app.config import settings

logger = logging.getLogger(__name__)

MAX_DIMENSION = 1200
WEBP_QUALITY = 80
MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
DOWNLOAD_TIMEOUT = 15.0
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


def _recipes_dir() -> Path:
    path = Path(settings.UPLOAD_DIR) / "recipes"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _process_and_save(image_bytes: bytes, recipe_id: uuid.UUID) -> str:
    """Resize, orient, convert to WebP, and save. Returns relative path."""
    img = Image.open(BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img)

    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")

    img.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.LANCZOS)

    filename = f"{recipe_id}.webp"
    dest = _recipes_dir() / filename
    img.save(dest, format="WEBP", quality=WEBP_QUALITY)

    return f"recipes/{filename}"


async def save_uploaded_image(
    recipe_id: uuid.UUID, file: UploadFile
) -> str:
    """Process an uploaded file and save as WebP. Returns relative path."""
    contents = await file.read()
    return _process_and_save(contents, recipe_id)


async def download_and_save_image(
    recipe_id: uuid.UUID, url: str
) -> str:
    """Download image from URL, process, and save as WebP. Returns relative path."""
    async with httpx.AsyncClient(
        follow_redirects=True, timeout=DOWNLOAD_TIMEOUT
    ) as client:
        response = await client.get(url)
        response.raise_for_status()

        content_type = response.headers.get("content-type", "").split(";")[0].strip()
        if content_type and content_type not in ALLOWED_CONTENT_TYPES:
            raise ValueError(f"Unsupported content type: {content_type}")

        if len(response.content) > MAX_DOWNLOAD_BYTES:
            raise ValueError("Image exceeds 10 MB size limit")

    return _process_and_save(response.content, recipe_id)


def delete_image(image_path: str) -> None:
    """Remove an image file from disk."""
    full_path = Path(settings.UPLOAD_DIR) / image_path
    if full_path.is_file():
        os.remove(full_path)
