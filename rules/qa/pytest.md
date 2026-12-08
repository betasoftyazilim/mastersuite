# PYTEST RULES

## PYTEST FIXTURE, ISOLATION & COVERAGE INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Fixtures Over Boilerplate:** Use `@pytest.fixture` with explicit scopes (`function` default; `session` only for immutable resources) and `yield` for guaranteed teardown.
2. **Parametrized Cases:** Use `@pytest.mark.parametrize` to cover boundary inputs, Turkish UTF-8 strings, and error cases concisely without duplicating test functions.
3. **Strict Isolation:** Use `tmp_path` for temporary files and `monkeypatch` for env/attribute overrides; never mutate global state or touch real external services in unit tests.
4. **Explicit Assertions:** Assert concrete values and specific exception types/messages with `pytest.raises(ValueError, match="...")`; never write bare `except` or empty assertions.
5. **Async & Markers:** Use `pytest-asyncio` with explicit event-loop discipline; mark slow/integration tests (`@pytest.mark.integration`) so unit runs stay fast.
6. **Environment Discipline:** Always run `pytest` inside the project's virtual environment (`uv run pytest` / `.venv/Scripts/pytest`).
7. **Verification:** Execute targeted tests (`pytest path/to/test_file.py -q`) and report exact pass/fail counts.
