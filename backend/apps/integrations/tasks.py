from __future__ import annotations

from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from apps.integrations.idempotency import IDEMPOTENCY_WINDOW
from apps.integrations.models import IdempotencyKey


@shared_task(name="integrations.cleanup_expired_idempotency_keys")
def cleanup_expired_idempotency_keys() -> int:
    cutoff = timezone.now() - IDEMPOTENCY_WINDOW - timedelta(hours=1)
    deleted, _ = IdempotencyKey.all_objects.filter(created_at__lt=cutoff).delete()
    return deleted
