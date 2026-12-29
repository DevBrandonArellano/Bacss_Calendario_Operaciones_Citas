from rest_framework.routers import DefaultRouter

from apps.integrations.admin_views import ApiKeyAdminViewSet, OAuthClientAdminViewSet

router = DefaultRouter()
router.register("api-keys", ApiKeyAdminViewSet, basename="api-key-admin")
router.register("oauth-clients", OAuthClientAdminViewSet, basename="oauth-client-admin")

urlpatterns = router.urls
