# PYTHON RULES (3.12+)

## PYTHON 3.12+ CODING STANDARDS & NEGATIVE CONSTRAINTS
### 1. STRICTLY FORBIDDEN PYTHON PATTERNS
1. **Bare Except Ban:** Writing `except:` without an explicit exception class is STRICTLY FORBIDDEN. It catches `SystemExit` and `KeyboardInterrupt`, masking fatal bugs. Catch specific exceptions or log `except Exception as e:`.
2. **Mutable Default Argument Ban:** Using empty lists or dictionaries as default arguments (`def fn(items=[]):`) is FORBIDDEN. Use `None` as default and initialize internally.
3. **Unmanaged Resource Access:** Calling `open()` without a context manager (`with open(...) as f:`) is FORBIDDEN.
4. **Missing Type Hints:** Function parameters and return values must specify explicit type annotations.
5. **Wildcard Imports:** `from module import *` is FORBIDDEN to prevent namespace pollution.
6. **Hardcoded Platform Paths:** Platform-specific path strings (`"C:\\dir\\file.txt"`) are BANNED. Always use `pathlib.Path`.
7. **Blocking I/O in Asyncio:** Synchronous calls (`time.sleep`, synchronous `requests.get`) inside `async def` are FORBIDDEN. Use `asyncio.sleep` and `httpx.AsyncClient`.

## PYTHON ERROR RESOLUTIONS & RESOURCE PATTERNS
### 1. MUTABLE DEFAULT ARGUMENT PATTERN
```python
# CORRECT IMPLEMENTATION:
from typing import Optional

def add_task(task: str, task_list: Optional[list[str]] = None) -> list[str]:
    if task_list is None:
        task_list = []
    task_list.append(task)
    return task_list
```

### 2. CROSS-PLATFORM PATHLIB MANAGEMENT
```python
from pathlib import Path

target_file = Path("storage") / "reports" / "summary.json"
target_file.parent.mkdir(parents=True, exist_ok=True)
with target_file.open("w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, indent=2)
```

### 3. NON-BLOCKING ASYNC HTTP
```python
import httpx

async def fetch_api(url: str) -> dict:
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        return resp.json()
```
