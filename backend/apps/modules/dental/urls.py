from rest_framework.routers import DefaultRouter

from apps.modules.dental.views import DentalRecordViewSet

router = DefaultRouter()
router.register("records", DentalRecordViewSet, basename="dental-record")

urlpatterns = router.urls
