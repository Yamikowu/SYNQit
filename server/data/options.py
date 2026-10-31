"""Controlled options, checked against the owning Contract on load."""
from __future__ import annotations

import json
from pathlib import Path
from typing import cast

from contracts.models import OptionsResponse
from contracts.validation import load_schema, validate_contract

ROOT = Path(__file__).resolve().parents[2]


def get_practice_options() -> OptionsResponse:
    value = json.loads((ROOT / 'contracts/examples/options-response.json').read_text(encoding='utf-8'))
    validate_contract('OptionsResponse', value)
    definitions = cast(dict[str, dict[str, object]], load_schema()['$defs'])
    for field, definition in [('styles', 'Style'), ('difficulties', 'Difficulty'), ('focuses', 'Focus')]:
        ids = [item['id'] for item in value[field]]
        if len(ids) != len(set(ids)) or set(ids) != set(cast(list[str], definitions[definition]['enum'])):
            raise ValueError('Options must cover contract enums exactly')
    instruments = value['allowedInstruments']
    if len(instruments) != len(set(instruments)) or set(instruments) != set(cast(list[str], definitions['InstrumentId']['enum'])):
        raise ValueError('Instrument options do not match contract')
    expected = {'steady_backbeat': 'snare', 'offbeat_hihat': 'hihat', 'kick_coordination': 'kick'}
    if {item['id']: item['requiredInstrument'] for item in value['focuses']} != expected:
        raise ValueError('Focus options conflict with Contract RULES')
    return cast(OptionsResponse, value)
