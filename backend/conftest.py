import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def _clear_cache_between_tests():
    """Keep DRF throttle counters isolated between independent test cases."""
    cache.clear()
    yield
    cache.clear()
