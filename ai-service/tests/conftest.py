import pytest

@pytest.fixture(autouse=True)
def no_network_lookup(monkeypatch, request):
    if "dependencies" not in request.node.name:
        monkeypatch.setenv("OSV_DISABLED", "1")
