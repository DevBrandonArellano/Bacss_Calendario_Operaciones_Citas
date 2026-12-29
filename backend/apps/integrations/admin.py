from django.contrib import admin

from apps.integrations.models import ApiKey, OAuthClient


@admin.register(ApiKey)
class ApiKeyAdmin(admin.ModelAdmin):
    list_display = ["name", "prefix", "organization", "status", "last_used_at", "created_at"]
    list_filter = ["status", "organization"]
    readonly_fields = ["prefix", "secret_hash", "created_at", "updated_at"]


@admin.register(OAuthClient)
class OAuthClientAdmin(admin.ModelAdmin):
    list_display = ["name", "client_id", "organization", "status", "created_at"]
    list_filter = ["status", "organization"]
    readonly_fields = ["client_id", "client_secret_hash", "created_at", "updated_at"]
