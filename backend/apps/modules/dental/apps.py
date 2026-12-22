from django.apps import AppConfig


class DentalConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.modules.dental"
    label = "dental"
    verbose_name = "Odontología"

    def ready(self) -> None:
        from core.modules.registry import ModuleDefinition, register_module

        register_module(
            ModuleDefinition(module_code="dental", app_label="dental", url_prefix="/api/modules/dental/")
        )
