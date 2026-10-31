"""JSON Schema shape validation only; musical rules belong to server.verifier."""
from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path
from typing import cast

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError


@lru_cache(maxsize=1)
def load_schema() -> dict[str, object]:
    return cast(dict[str, object], json.loads(Path(__file__).with_name("schema.json").read_text(encoding="utf-8")))


def validate_contract(definition: str, value: object) -> None:
    """Raise jsonschema.ValidationError for invalid data; never coerce input.

    This only checks shape/numeric constraints, not cross-field musical rules.
    A new validator is created per call so callers share no mutable resolver state.
    """
    schema = load_schema()
    definitions = cast(dict[str, object], schema["$defs"])
    if definition not in definitions:
        raise ValueError(f"Unknown contract definition: {definition}")
    # Python JSON decoders may accept NaN/Infinity; these are not valid wire JSON.
    pending = [value]
    while pending:
        item = pending.pop()
        if isinstance(item, float) and not math.isfinite(item):
            raise ValidationError("Non-finite numbers are not valid contract JSON")
        if isinstance(item, dict):
            pending.extend(item.values())
        elif isinstance(item, list):
            pending.extend(item)
    target = {**schema, "$ref": f"#/$defs/{definition}"}
    Draft202012Validator(target).validate(value)
