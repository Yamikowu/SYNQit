"""Internal evidence context; never changes the public PlannerResult contract."""
from __future__ import annotations

import json
import os
from contextvars import ContextVar
from pathlib import Path

record_directory: ContextVar[Path | None] = ContextVar('record_directory', default=None)


def sanitize(text: str) -> str:
    for name in ('GEMINI_API_KEY', 'OPENAI_API_KEY'):
        secret = os.environ.get(name, '')
        if secret:
            text = text.replace(secret, '[REDACTED]')
    return text


def write_record(directory: Path, name: str, value: object) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    # Exclusive creation: evidence must never silently replace an earlier event.
    with (directory / f'{name}.json').open('x', encoding='utf-8') as stream:
        stream.write(sanitize(json.dumps(value, ensure_ascii=False, indent=2)) + '\n')
