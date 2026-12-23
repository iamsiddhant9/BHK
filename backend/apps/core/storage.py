from __future__ import annotations

import hashlib
import json
import mimetypes
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible


def _parse_cloudinary_config() -> tuple[str, str, str]:
    raw_url = (getattr(settings, "CLOUDINARY_URL", "") or "").strip()
    if raw_url:
        parsed = urllib.parse.urlparse(raw_url)
        cloud_name = (parsed.hostname or "").strip()
        api_key = urllib.parse.unquote(parsed.username or "").strip()
        api_secret = urllib.parse.unquote(parsed.password or "").strip()
        if cloud_name and api_key and api_secret:
            return cloud_name, api_key, api_secret

    cloud_name = (getattr(settings, "CLOUDINARY_CLOUD_NAME", "") or "").strip()
    api_key = (getattr(settings, "CLOUDINARY_API_KEY", "") or "").strip()
    api_secret = (getattr(settings, "CLOUDINARY_API_SECRET", "") or "").strip()
    return cloud_name, api_key, api_secret


def _sign_cloudinary_params(params: dict[str, str], api_secret: str) -> str:
    serialized = "&".join(f"{k}={params[k]}" for k in sorted(params) if params[k] != "")
    return hashlib.sha1(f"{serialized}{api_secret}".encode()).hexdigest()


def _encode_multipart(fields: dict[str, str], filename: str, content_type: str, data: bytes) -> tuple[bytes, str]:
    boundary = f"----bhkBoundary{uuid.uuid4().hex}"
    chunks: list[bytes] = []
    for key, val in fields.items():
        chunks.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{key}"\r\n\r\n'
                f"{val}\r\n"
            ).encode()
        )
    chunks.append(
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode()
        + data
        + b"\r\n"
    )
    chunks.append(f"--{boundary}--\r\n".encode())
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


@deconstructible
class CloudinaryMediaStorage(Storage):
    """Lightweight Django Storage backend storing uploaded images on Cloudinary over HTTPS."""

    prefix = "bhk"

    def _credentials(self) -> tuple[str, str, str]:
        cloud_name, api_key, api_secret = _parse_cloudinary_config()
        if not (cloud_name and api_key and api_secret):
            raise RuntimeError(
                "Cloudinary credentials missing. Set CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME/KEY/SECRET."
            )
        return cloud_name, api_key, api_secret

    def _public_id_for_name(self, name: str) -> str:
        clean = name.lstrip("/").replace("\\", "/")
        stem = str(Path(clean).with_suffix("")).lstrip("/")
        if stem.startswith(f"{self.prefix}/"):
            return stem
        return f"{self.prefix}/{stem}"

    def _stored_name(self, name: str) -> str:
        clean = name.lstrip("/").replace("\\", "/")
        if clean.startswith(f"{self.prefix}/"):
            return clean
        return f"{self.prefix}/{clean}"

    def _open(self, name: str, mode: str = "rb") -> ContentFile:
        with urllib.request.urlopen(self.url(name), timeout=15) as resp:
            return ContentFile(resp.read(), name=name)

    def _save(self, name: str, content) -> str:
        cloud_name, api_key, api_secret = self._credentials()
        if hasattr(content, "seek"):
            content.seek(0)
        raw_bytes = content.read()
        stored_name = self._stored_name(name)
        public_id = self._public_id_for_name(stored_name)
        timestamp = str(int(time.time()))
        params_to_sign = {
            "overwrite": "true",
            "public_id": public_id,
            "timestamp": timestamp,
        }
        signature = _sign_cloudinary_params(params_to_sign, api_secret)

        mime, _ = mimetypes.guess_type(name)
        resource_type = "video" if (mime or "").startswith("video/") else "image"
        filename = Path(name).name or "upload.jpg"
        body, content_type = _encode_multipart(
            {
                **params_to_sign,
                "api_key": api_key,
                "signature": signature,
            },
            filename=filename,
            content_type=mime or "application/octet-stream",
            data=raw_bytes,
        )
        req = urllib.request.Request(
            f"https://api.cloudinary.com/v1_1/{cloud_name}/{resource_type}/upload",
            data=body,
            headers={"Content-Type": content_type},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        returned_public_id = payload.get("public_id") or public_id
        fmt = payload.get("format") or Path(filename).suffix.lstrip(".")
        return f"{returned_public_id}.{fmt}" if fmt else returned_public_id

    def exists(self, name: str) -> bool:
        return False

    def delete(self, name: str) -> None:
        if not name:
            return
        try:
            cloud_name, api_key, api_secret = self._credentials()
        except RuntimeError:
            return
        public_id = self._public_id_for_name(name)
        timestamp = str(int(time.time()))
        params = {"public_id": public_id, "timestamp": timestamp}
        signature = _sign_cloudinary_params(params, api_secret)
        encoded = urllib.parse.urlencode(
            {**params, "api_key": api_key, "signature": signature}
        ).encode("utf-8")
        req = urllib.request.Request(
            f"https://api.cloudinary.com/v1_1/{cloud_name}/image/destroy",
            data=encoded,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10):
                return
        except Exception:
            return

    def url(self, name: str) -> str:
        if name.startswith(("http://", "https://")):
            return name
        cloud_name, _, _ = _parse_cloudinary_config()
        clean = name.lstrip("/")
        if not cloud_name:
            return f"{settings.MEDIA_URL}{clean}"
        mime, _ = mimetypes.guess_type(clean)
        resource_type = "video" if (mime or "").startswith("video/") else "image"
        return f"https://res.cloudinary.com/{cloud_name}/{resource_type}/upload/{clean}"


def build_media_url(field_file, request=None) -> str | None:
    """Return a browser-reliable URL for uploaded media, proxying .r2.dev S3 buckets via /api/v1/media/."""
    if not field_file or not getattr(field_file, "name", ""):
        return None

    clean_name = str(field_file.name).lstrip("/")
    use_s3 = bool(getattr(settings, "USE_S3_STORAGE", False))
    custom_domain = (getattr(settings, "AWS_S3_CUSTOM_DOMAIN", "") or "").strip().lower()
    use_proxy = bool(getattr(settings, "USE_MEDIA_PROXY", False)) or (
        use_s3 and (not custom_domain or custom_domain.endswith(".r2.dev"))
    )

    if use_proxy and clean_name.startswith(("properties/", "avatars/")):
        relative_url = f"/api/v1/media/{clean_name}"
        return request.build_absolute_uri(relative_url) if request else relative_url

    raw_url = field_file.url
    if raw_url.startswith(("http://", "https://")):
        return raw_url
    return request.build_absolute_uri(raw_url) if request else raw_url
