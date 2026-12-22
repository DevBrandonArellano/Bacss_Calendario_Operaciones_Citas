from datetime import date, time, timedelta

import pytest
from django.urls import reverse
from rest_framework import status

from apps.branches.models import Branch
from apps.scheduling.models import AvailabilityBlock, Schedule
from apps.services.models import Employee, Service

pytestmark = pytest.mark.django_db


@pytest.fixture
def branch(organization):
    return Branch.all_objects.create(organization=organization, name="Sucursal Norte")


@pytest.fixture
def service(organization):
    return Service.all_objects.create(
        organization=organization, name="Corte", duration_minutes=30, price="10.00"
    )


@pytest.fixture
def employee(organization, branch, service):
    emp = Employee.all_objects.create(
        organization=organization, branch=branch, first_name="Ana", last_name="P"
    )
    emp.services.add(service)
    return emp


def test_create_schedule_requires_branch_or_employee(auth_client):
    response = auth_client.post(
        reverse("schedule-list"),
        {"weekday": 0, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_create_schedule_rejects_end_before_start(auth_client, branch):
    response = auth_client.post(
        reverse("schedule-list"),
        {"branch": str(branch.id), "weekday": 0, "start_time": "17:00", "end_time": "09:00"},
        format="json",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_create_schedule_assigns_organization(auth_client, organization, branch):
    response = auth_client.post(
        reverse("schedule-list"),
        {"branch": str(branch.id), "weekday": 0, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )

    assert response.status_code == status.HTTP_201_CREATED
    schedule = Schedule.all_objects.get(id=response.data["id"])
    assert schedule.organization_id == organization.id


def test_list_schedules_never_returns_other_organization_data(
    auth_client, organization, other_organization, branch
):
    Schedule.all_objects.create(
        organization=organization, branch=branch, weekday=0, start_time=time(9, 0), end_time=time(17, 0)
    )
    other_branch = Branch.all_objects.create(organization=other_organization, name="Ajena")
    Schedule.all_objects.create(
        organization=other_organization,
        branch=other_branch,
        weekday=0,
        start_time=time(9, 0),
        end_time=time(17, 0),
    )

    response = auth_client.get(reverse("schedule-list"))

    assert response.data["count"] == 1


def test_availability_endpoint_returns_slots(auth_client, organization, branch, employee, service):
    from datetime import date

    target = date.today() + timedelta(days=(7 - date.today().weekday()) % 7 or 7)
    Schedule.all_objects.create(
        organization=organization,
        branch=branch,
        weekday=target.weekday(),
        start_time=time(9, 0),
        end_time=time(17, 0),
    )
    Schedule.all_objects.create(
        organization=organization,
        employee=employee,
        weekday=target.weekday(),
        start_time=time(9, 0),
        end_time=time(17, 0),
    )

    response = auth_client.get(
        reverse("availability"),
        {"service_id": str(service.id), "branch_id": str(branch.id), "date": str(target)},
    )

    assert response.status_code == status.HTTP_200_OK
    assert len(response.data["slots"]) > 0


def test_availability_endpoint_rejects_unknown_service(auth_client, branch):
    from datetime import date

    response = auth_client.get(
        reverse("availability"),
        {
            "service_id": "00000000-0000-0000-0000-000000000000",
            "branch_id": str(branch.id),
            "date": str(date.today()),
        },
    )

    assert response.status_code == status.HTTP_404_NOT_FOUND


# --- Pantalla de horarios: filtros, solapamientos y aislamiento (2026-12-17) ---


def _schedule(organization, **kwargs):
    defaults = {"weekday": 0, "start_time": time(9, 0), "end_time": time(17, 0)}
    defaults.update(kwargs)
    return Schedule.all_objects.create(organization=organization, **defaults)


def test_list_schedules_filters_by_employee(auth_client, organization, branch, employee):
    _schedule(organization, branch=branch)
    own = _schedule(organization, employee=employee)

    response = auth_client.get(reverse("schedule-list"), {"employee": str(employee.id)})

    assert response.status_code == status.HTTP_200_OK
    assert [row["id"] for row in response.data["results"]] == [str(own.id)]


def test_list_schedules_filters_by_branch(auth_client, organization, branch, employee):
    own = _schedule(organization, branch=branch)
    _schedule(organization, employee=employee)

    response = auth_client.get(reverse("schedule-list"), {"branch": str(branch.id)})

    assert [row["id"] for row in response.data["results"]] == [str(own.id)]


def test_create_schedule_rejects_overlap_with_same_owner_and_kind(auth_client, organization, employee):
    _schedule(organization, employee=employee, start_time=time(9, 0), end_time=time(13, 0))

    response = auth_client.post(
        reverse("schedule-list"),
        {"employee": str(employee.id), "weekday": 0, "start_time": "12:00", "end_time": "18:00"},
        format="json",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_create_schedule_allows_adjacent_blocks_and_breaks_inside_hours(auth_client, organization, employee):
    _schedule(organization, employee=employee, start_time=time(9, 0), end_time=time(13, 0))

    adjacent = auth_client.post(
        reverse("schedule-list"),
        {"employee": str(employee.id), "weekday": 0, "start_time": "13:00", "end_time": "18:00"},
        format="json",
    )
    lunch = auth_client.post(
        reverse("schedule-list"),
        {
            "employee": str(employee.id),
            "weekday": 0,
            "start_time": "12:00",
            "end_time": "14:00",
            "is_break": True,
        },
        format="json",
    )

    assert adjacent.status_code == status.HTTP_201_CREATED
    assert lunch.status_code == status.HTTP_201_CREATED


def test_create_schedule_overlap_on_other_weekday_or_owner_is_allowed(
    auth_client, organization, branch, employee
):
    _schedule(organization, employee=employee)

    other_day = auth_client.post(
        reverse("schedule-list"),
        {"employee": str(employee.id), "weekday": 1, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )
    branch_hours = auth_client.post(
        reverse("schedule-list"),
        {"branch": str(branch.id), "weekday": 0, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )

    assert other_day.status_code == status.HTTP_201_CREATED
    assert branch_hours.status_code == status.HTTP_201_CREATED


def test_update_schedule_does_not_conflict_with_itself(auth_client, organization, employee):
    existing = _schedule(organization, employee=employee, start_time=time(9, 0), end_time=time(13, 0))

    response = auth_client.patch(
        reverse("schedule-detail", args=[existing.id]), {"end_time": "14:00"}, format="json"
    )

    assert response.status_code == status.HTTP_200_OK
    existing.refresh_from_db()
    assert existing.end_time == time(14, 0)


def test_update_schedule_rejects_invalid_range_with_partial_data(auth_client, organization, employee):
    existing = _schedule(organization, employee=employee, start_time=time(9, 0), end_time=time(13, 0))

    response = auth_client.patch(
        reverse("schedule-detail", args=[existing.id]), {"start_time": "15:00"}, format="json"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_create_schedule_rejects_employee_of_other_organization(auth_client, other_organization):
    foreign_branch = Branch.all_objects.create(organization=other_organization, name="Ajena")
    foreign_employee = Employee.all_objects.create(
        organization=other_organization, branch=foreign_branch, first_name="X", last_name="Y"
    )

    by_employee = auth_client.post(
        reverse("schedule-list"),
        {"employee": str(foreign_employee.id), "weekday": 0, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )
    by_branch = auth_client.post(
        reverse("schedule-list"),
        {"branch": str(foreign_branch.id), "weekday": 0, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )

    assert by_employee.status_code == status.HTTP_400_BAD_REQUEST
    assert by_branch.status_code == status.HTTP_400_BAD_REQUEST
    assert not Schedule.all_objects.filter(organization=other_organization).exists()


def test_professional_can_read_but_not_write_schedules(
    api_client, organization, system_roles, make_user, branch
):
    professional = make_user(organization, "pro@motorsecuador.test", roles=["professional"])
    api_client.force_authenticate(professional)

    read = api_client.get(reverse("schedule-list"))
    write = api_client.post(
        reverse("schedule-list"),
        {"branch": str(branch.id), "weekday": 0, "start_time": "09:00", "end_time": "17:00"},
        format="json",
    )

    assert read.status_code == status.HTTP_200_OK
    assert write.status_code == status.HTTP_403_FORBIDDEN


def _block(organization, day, **kwargs):
    defaults = {"start_time": time(0, 0), "end_time": time(23, 59), "reason": "holiday"}
    defaults.update(kwargs)
    return AvailabilityBlock.all_objects.create(organization=organization, date=day, **defaults)


def test_list_blocks_filters_by_date_range_and_employee(auth_client, organization, employee):
    today = date(2026, 12, 17)
    _block(organization, today - timedelta(days=1), employee=employee)
    upcoming = _block(organization, today, employee=employee)
    _block(organization, today + timedelta(days=3))

    response = auth_client.get(
        reverse("availability-block-list"), {"date__gte": today.isoformat(), "employee": str(employee.id)}
    )

    assert response.status_code == status.HTTP_200_OK
    assert [row["id"] for row in response.data["results"]] == [str(upcoming.id)]


def test_create_block_rejects_employee_of_other_organization(auth_client, other_organization):
    foreign_branch = Branch.all_objects.create(organization=other_organization, name="Ajena")
    foreign_employee = Employee.all_objects.create(
        organization=other_organization, branch=foreign_branch, first_name="X", last_name="Y"
    )

    response = auth_client.post(
        reverse("availability-block-list"),
        {
            "employee": str(foreign_employee.id),
            "date": "2026-12-24",
            "start_time": "00:00",
            "end_time": "23:59",
            "reason": "vacation",
        },
        format="json",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_overlap_error_message_is_specific(auth_client, organization, employee):
    _schedule(organization, employee=employee, start_time=time(9, 0), end_time=time(13, 0))

    response = auth_client.post(
        reverse("schedule-list"),
        {"employee": str(employee.id), "weekday": 0, "start_time": "10:00", "end_time": "11:00"},
        format="json",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["message"] == "Ya existe un horario que se cruza con ese rango ese día."


def test_create_block_assigns_organization_from_user(auth_client, organization, employee):
    response = auth_client.post(
        reverse("availability-block-list"),
        {
            "employee": str(employee.id),
            "date": "2026-12-24",
            "start_time": "00:00",
            "end_time": "23:59",
            "reason": "vacation",
            "notes": "Navidad",
        },
        format="json",
    )

    assert response.status_code == status.HTTP_201_CREATED
    block = AvailabilityBlock.all_objects.get(id=response.data["id"])
    assert block.organization_id == organization.id


def test_create_block_rejects_end_before_start(auth_client):
    response = auth_client.post(
        reverse("availability-block-list"),
        {"date": "2026-12-24", "start_time": "15:00", "end_time": "09:00", "reason": "holiday"},
        format="json",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["message"] == "La hora de inicio debe ser anterior a la de fin."
