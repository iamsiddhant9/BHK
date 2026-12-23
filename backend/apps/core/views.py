import mimetypes
import posixpath
import re

import redis
from django.conf import settings
from django.core.files.storage import default_storage
from django.db import connection
from django.http import FileResponse, HttpResponse
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

ALLOWED_MEDIA_PREFIXES = ("properties/", "avatars/")
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


class HealthCheckView(APIView):
    """Health check verifying database, PostGIS extension, and Redis connectivity."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        db_status = "ok"
        postgis_status = "ok"
        redis_status = "ok"

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.execute("SELECT PostGIS_Version();")
                row = cursor.fetchone()
                if not row or not row[0]:
                    postgis_status = "unavailable"
        except Exception as exc:
            db_status = f"error: {exc.__class__.__name__}"
            postgis_status = "error"

        if not getattr(settings, "REDIS_URL", ""):
            redis_status = "in_memory"
        else:
            try:
                client = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=1)
                client.ping()
            except Exception as exc:
                redis_status = f"error: {exc.__class__.__name__}"

        overall_ok = (
            db_status == "ok"
            and postgis_status == "ok"
            and redis_status in {"ok", "in_memory"}
        )
        http_status = status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE

        media_storage = (
            "s3"
            if getattr(settings, "USE_S3_STORAGE", False)
            else ("cloudinary" if getattr(settings, "USE_CLOUDINARY", False) else "local")
        )

        return Response(
            {
                "status": "ok" if overall_ok else "degraded",
                "service": "bhk-backend",
                "version": "1.0.0",
                "database": db_status,
                "postgis": postgis_status,
                "redis": redis_status,
                "media_storage": media_storage,
            },
            status=http_status,
        )


class PublicMediaView(APIView):
    """Stream property photos, videos, and avatars through the API domain for reliable ISP delivery."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request, media_path: str):
        raw = (media_path or "").replace("\\", "/").strip()
        if not raw or "\x00" in raw:
            return HttpResponse(status=404)

        normalized = posixpath.normpath(raw.lstrip("/"))
        if normalized.startswith(("../", "/")) or normalized in {".", ".."}:
            return HttpResponse(status=404)
        if not normalized.startswith(ALLOWED_MEDIA_PREFIXES):
            return HttpResponse(status=404)

        try:
            if not default_storage.exists(normalized):
                return HttpResponse(status=404)
            file_handle = default_storage.open(normalized, "rb")
        except Exception:
            return HttpResponse(status=404)

        content_type, _ = mimetypes.guess_type(normalized)
        if not content_type:
            content_type = "image/webp" if normalized.lower().endswith(".webp") else "application/octet-stream"

        range_header = (request.META.get("HTTP_RANGE") or "").strip()
        if range_header:
            match = RANGE_RE.match(range_header)
            try:
                total_size = default_storage.size(normalized)
            except Exception:
                total_size = None
            if match and total_size:
                start_str, end_str = match.groups()
                start = int(start_str) if start_str else 0
                end = int(end_str) if end_str else total_size - 1
                end = min(end, total_size - 1)
                if 0 <= start <= end < total_size:
                    try:
                        file_handle.seek(start)
                        chunk = file_handle.read(end - start + 1)
                    finally:
                        file_handle.close()
                    resp = HttpResponse(chunk, status=206, content_type=content_type)
                    resp["Content-Range"] = f"bytes {start}-{end}/{total_size}"
                    resp["Content-Length"] = str(len(chunk))
                    resp["Accept-Ranges"] = "bytes"
                    resp["Cache-Control"] = "public, max-age=31536000, immutable"
                    resp["Access-Control-Allow-Origin"] = "*"
                    resp["X-Content-Type-Options"] = "nosniff"
                    return resp

        resp = FileResponse(file_handle, content_type=content_type)
        resp["Accept-Ranges"] = "bytes"
        resp["Cache-Control"] = "public, max-age=31536000, immutable"
        resp["Access-Control-Allow-Origin"] = "*"
        resp["X-Content-Type-Options"] = "nosniff"
        return resp
