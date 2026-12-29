from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.integrations.appointment_views import AppointmentPublicViewSet
from apps.integrations.oauth_views import TokenView
from apps.integrations.resource_views import (
    AvailabilityPublicView,
    CustomerPublicViewSet,
    ServicePublicViewSet,
)

router = DefaultRouter()
router.register("customers", CustomerPublicViewSet, basename="public-customer")
router.register("services", ServicePublicViewSet, basename="public-service")
router.register("appointments", AppointmentPublicViewSet, basename="public-appointment")

urlpatterns = [
    path("oauth/token/", TokenView.as_view(), name="public-oauth-token"),
    path("availability/", AvailabilityPublicView.as_view(), name="public-availability"),
] + router.urls
