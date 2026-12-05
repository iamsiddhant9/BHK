import redis
from django.conf import settings
from django.db import connection
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView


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
