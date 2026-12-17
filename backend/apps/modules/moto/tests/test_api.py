import pytest
from django.urls import reverse
from rest_framework import status

from apps.modules.moto.models import Motorcycle, WorkOrder, WorkOrderItemType, WorkOrderStatus

pytestmark = pytest.mark.django_db


class TestModuloInactivo:
    """Sin `ModuleActivation(module_code='moto')`, toda ruta del módulo
    responde 404, no 403 (docs/module-system.md)."""

    def test_listar_motos_sin_modulo_activo_devuelve_404(self, auth_client):
        response = auth_client.get(reverse("motorcycle-list"))
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_crear_moto_sin_modulo_activo_devuelve_404(self, auth_client, customer):
        response = auth_client.post(
            reverse("motorcycle-list"),
            {"customer": str(customer.id), "plate": "AAA-111", "brand": "Suzuki", "model": "GN125"},
        )
        assert response.status_code == status.HTTP_404_NOT_FOUND

    def test_listar_ordenes_sin_modulo_activo_devuelve_404(self, auth_client):
        response = auth_client.get(reverse("work-order-list"))
        assert response.status_code == status.HTTP_404_NOT_FOUND


class TestMotorcycleApi:
    def test_crea_una_moto(self, auth_client, moto_active, organization, customer):
        response = auth_client.post(
            reverse("motorcycle-list"),
            {"customer": str(customer.id), "plate": "AAA-111", "brand": "Suzuki", "model": "GN125"},
        )

        assert response.status_code == status.HTTP_201_CREATED
        motorcycle = Motorcycle.all_objects.get(id=response.data["id"])
        assert motorcycle.organization_id == organization.id

    def test_aislamiento_por_tenant(self, auth_client, moto_active, other_organization):
        from apps.customers.models import Customer

        other_customer = Customer.all_objects.create(
            organization=other_organization, first_name="Otro", last_name="Cliente"
        )
        Motorcycle.all_objects.create(
            organization=other_organization,
            customer=other_customer,
            plate="ZZZ-999",
            brand="BMW",
            model="F800",
        )

        response = auth_client.get(reverse("motorcycle-list"))

        assert response.status_code == status.HTTP_200_OK
        plates = [item["plate"] for item in response.data["results"]]
        assert "ZZZ-999" not in plates

    def test_registra_historial_vehicular(self, auth_client, moto_active, motorcycle):
        response = auth_client.post(
            reverse("motorcycle-history", args=[motorcycle.id]),
            {"service_date": "2026-01-01", "mileage": 5000, "service_description": "Cambio de aceite"},
        )
        assert response.status_code == status.HTTP_201_CREATED

        list_response = auth_client.get(reverse("motorcycle-history", args=[motorcycle.id]))
        assert list_response.status_code == status.HTTP_200_OK
        assert len(list_response.data["results"]) == 1


class TestWorkOrderApi:
    def test_crea_orden_de_trabajo(self, auth_client, moto_active, motorcycle):
        response = auth_client.post(reverse("work-order-list"), {"motorcycle_id": str(motorcycle.id)})

        assert response.status_code == status.HTTP_201_CREATED
        assert response.data["status"] == WorkOrderStatus.RECEIVED

    def test_transicion_via_api(self, auth_client, moto_active, organization, motorcycle):
        work_order = WorkOrder.all_objects.create(organization=organization, motorcycle=motorcycle)

        response = auth_client.post(
            reverse("work-order-transition", args=[work_order.id]), {"status": WorkOrderStatus.DIAGNOSIS}
        )

        assert response.status_code == status.HTTP_200_OK
        assert response.data["status"] == WorkOrderStatus.DIAGNOSIS

    def test_transicion_invalida_devuelve_409(self, auth_client, moto_active, organization, motorcycle):
        work_order = WorkOrder.all_objects.create(organization=organization, motorcycle=motorcycle)

        response = auth_client.post(
            reverse("work-order-transition", args=[work_order.id]), {"status": WorkOrderStatus.DELIVERED}
        )

        assert response.status_code == status.HTTP_409_CONFLICT

    def test_agrega_item_y_recalcula_total(self, auth_client, moto_active, organization, motorcycle):
        work_order = WorkOrder.all_objects.create(organization=organization, motorcycle=motorcycle)

        response = auth_client.post(
            reverse("work-order-items", args=[work_order.id]),
            {
                "item_type": WorkOrderItemType.PART,
                "description": "Filtro",
                "quantity": 2,
                "unit_price": "7.50",
            },
        )

        assert response.status_code == status.HTTP_201_CREATED
        work_order.refresh_from_db()
        assert work_order.total == 15


class TestListadosLegibles:
    """Las pantallas de listado muestran nombres, no UUIDs, y buscan en el servidor."""

    def test_moto_incluye_el_nombre_del_cliente(self, auth_client, moto_active, motorcycle):
        response = auth_client.get(reverse("motorcycle-detail", args=[motorcycle.id]))
        assert response.data["customer_name"] == "Cliente Uno"

    @pytest.mark.parametrize("query", ["abc-1", "yamaha", "FZ", "uno"])
    def test_busca_motos_por_placa_marca_modelo_o_cliente(self, auth_client, moto_active, motorcycle, query):
        response = auth_client.get(reverse("motorcycle-list"), {"search": query})
        assert [item["plate"] for item in response.data["results"]] == ["ABC-123"]

    def test_busqueda_sin_coincidencias(self, auth_client, moto_active, motorcycle):
        response = auth_client.get(reverse("motorcycle-list"), {"search": "kawasaki"})
        assert response.data["results"] == []

    def test_orden_incluye_placa_moto_y_cliente_sin_n_mas_1(
        self, auth_client, moto_active, organization, motorcycle, django_assert_max_num_queries
    ):
        for _ in range(3):
            WorkOrder.all_objects.create(organization=organization, motorcycle=motorcycle)

        with django_assert_max_num_queries(12):
            response = auth_client.get(reverse("work-order-list"))

        first = response.data["results"][0]
        assert first["motorcycle_plate"] == "ABC-123"
        assert first["motorcycle_label"] == "Yamaha FZ"
        assert first["customer_name"] == "Cliente Uno"
