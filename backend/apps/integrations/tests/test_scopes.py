import pytest

from apps.integrations.scopes import validate_scopes
from core import exceptions as domain_exceptions


def test_validate_scopes_accepts_known_scopes():
    validate_scopes(["customers:read", "appointments:write"])


def test_validate_scopes_rejects_unknown_scope():
    with pytest.raises(domain_exceptions.ValidationError) as exc_info:
        validate_scopes(["customers:read", "not_a_scope"])
    assert exc_info.value.details["invalid_scopes"] == ["not_a_scope"]
