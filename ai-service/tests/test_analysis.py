import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
headers = {"x-internal-token": "test-service"}


@pytest.fixture(autouse=True)
def config(monkeypatch):
    monkeypatch.setenv("AI_INTERNAL_TOKEN", "test-service")
    monkeypatch.setenv("AI_MODE", "demo")


def test_demo_redacts_evidence_and_labels_engine():
    response = client.post(
        "/internal/analyze",
        headers=headers,
        json={"log": "ERROR connection refused password=hunter2\nWARN retry"},
    )
    assert response.status_code == 200
    data = response.json()
    assert (data["mode"], data["errors"], data["warnings"]) == ("demo", 1, 1)
    assert "hunter2" not in response.text


def test_internal_auth_and_validation():
    assert client.post("/internal/analyze", json={"log": "ERR"}).status_code == 401
    assert (
        client.post("/internal/analyze", headers=headers, json={"log": ""}).status_code
        == 422
    )


@pytest.mark.parametrize(
    "remote,expected",
    [(401, 503), (402, 503), (404, 503), (429, 429), (500, 502), (200, 502), (0, 504)],
)
def test_provider_errors(monkeypatch, remote, expected):
    monkeypatch.setenv("AI_MODE", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "fixture")
    monkeypatch.setenv("OPENROUTER_MODEL", "fixture")

    def call(url, **kwargs):
        if not remote:
            raise httpx.ReadTimeout("fixture")
        return httpx.Response(
            remote, json={"choices": []}, request=httpx.Request("POST", url)
        )

    monkeypatch.setattr(httpx, "post", call)
    assert (
        client.post(
            "/internal/analyze", headers=headers, json={"log": "ERROR failed"}
        ).status_code
        == expected
    )


def test_structured_provider_contract(monkeypatch):
    monkeypatch.setenv("AI_MODE", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "fixture")
    monkeypatch.setenv("OPENROUTER_MODEL", "fixture")

    def call(url, **kwargs):
        assert kwargs["json"]["provider"]["require_parameters"] is True
        assert kwargs["json"]["response_format"]["json_schema"]["strict"] is True
        assert "private-value" not in str(kwargs["json"])
        result = {
            "summary": "Connection failed",
            "rootCause": "Insufficient evidence",
            "possibleCauses": [],
            "fixes": [],
            "evidence": ["ERROR failed"],
            "severity": "HIGH",
        }
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(result)}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx, "post", call)
    assert (
        client.post(
            "/internal/analyze",
            headers=headers,
            json={"log": "ERROR failed password=private-value"},
        ).json()["model"]
        == "fixture"
    )


def test_openrouter_check(monkeypatch, capsys):
    from app.check_openrouter import main

    monkeypatch.setenv("AI_MODE", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "fixture-secret")
    monkeypatch.setenv("OPENROUTER_MODEL", "fixture:free")

    def call(url, **kwargs):
        assert kwargs["headers"]["Authorization"] == "Bearer fixture-secret"
        assert (
            "ERROR Database connection refused"
            in kwargs["json"]["messages"][1]["content"]
        )
        content = json.dumps(
            {
                "summary": "Failure",
                "rootCause": "Unknown",
                "possibleCauses": [],
                "fixes": [],
                "evidence": ["ERROR Database connection refused"],
                "severity": "HIGH",
            }
        )
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": content}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx, "post", call)
    main()
    assert capsys.readouterr().out == "Validated OpenRouter analysis and evidence.\n"
