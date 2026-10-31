"""Generate Python and TypeScript wire types from the shared schema (stdlib only).

Run from any directory with Python 3.12. --check detects drift without writing.
Only supports this project's schema vocabulary; constraints stay in JSON Schema.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = json.loads((ROOT / 'contracts/schema.json').read_text(encoding="utf-8"))


def typescript(s: dict[str, object]) -> str:
    if '$ref' in s:
        return str(s['$ref']).split('/')[-1]
    if 'const' in s:
        value = s['const']
        if isinstance(value, list):
            return 'readonly [' + ', '.join(json.dumps(x) for x in value) + ']'
        return json.dumps(value)
    if 'enum' in s:
        return ' | '.join(json.dumps(v) for v in s['enum'])
    if 'oneOf' in s:
        return ' | '.join('(' + typescript(child) + ')' for child in s['oneOf'])
    kind = s['type']
    if kind == 'object':
        fields = ''.join(f'  {k}{"" if k in s.get("required", []) else "?"}: {typescript(v)};\n' for k, v in s['properties'].items())
        return '{\n' + fields + '}'
    if kind == 'array':
        return 'Array<' + typescript(s['items']) + '>'
    return {'integer': 'number', 'number': 'number', 'string': 'string', 'null': 'null', 'boolean': 'boolean'}[kind]


def python_types() -> str:
    lines = ['"""Generated Contract v2 wire types; do not edit by hand.',
             'Run scripts/generate-contract-types.py after changing schema.json.',
             'HTTP keys stay camelCase; TypedDict does not validate runtime values.',
             '"""', 'from __future__ import annotations', '',
             'from typing import Literal, NotRequired, Protocol, TypedDict, TypeAlias', '']
    emitted: set[str] = set()

    def emit(name: str, s: dict[str, object]) -> str:
        if name in emitted:
            return name
        if '$ref' in s:
            return str(s['$ref']).split('/')[-1]
        if s.get('type') == 'object':
            fields = []
            for key, value in s['properties'].items():
                field_type = convert(value, name + key[0].upper() + key[1:])
                if key not in s.get('required', []):
                    field_type = f'NotRequired[{field_type}]'
                fields.append(f'    {key}: {field_type}')
            lines.extend([f'class {name}(TypedDict):', *fields, ''])
        else:
            field_type = convert(s, name + 'Value')
            lines.extend([f'{name}: TypeAlias = {field_type}', ''])
        emitted.add(name)
        return name

    def convert(s: dict[str, object], hint: str) -> str:
        if '$ref' in s:
            return str(s['$ref']).split('/')[-1]
        if 'const' in s:
            value = s['const']
            if isinstance(value, list):
                return 'list[Literal[' + ', '.join(repr(v) for v in dict.fromkeys(value)) + ']]'
            return f'Literal[{value!r}]'
        if 'enum' in s:
            return 'Literal[' + ', '.join(repr(v) for v in s['enum']) + ']'
        if 'oneOf' in s:
            return ' | '.join(emit(hint + str(i + 1), value) for i, value in enumerate(s['oneOf']))
        kind = s['type']
        if kind == 'object':
            return emit(hint, s)
        if kind == 'array':
            return 'list[' + convert(s['items'], hint + 'Item') + ']'
        return {'string': 'str', 'integer': 'int', 'number': 'float', 'null': 'None', 'boolean': 'bool'}[kind]

    for name, definition in SCHEMA['$defs'].items():
        emit(name, definition)
    lines += ['class PlannerResult(TypedDict):', '    candidate: object', '    generation: GenerationMetadata', '',
              'class GeneratePractice(Protocol):', '    async def __call__(self, request: PracticeRequest) -> PlannerResult: ...', '',
              'class ValidatePractice(Protocol):', '    def __call__(self, request: PracticeRequest, candidate: object) -> ValidationResult: ...', '',
              'class ScorePerformance(Protocol):', '    def __call__(self, pattern: PracticePattern, performance: list[PerformanceEvent], options: ScoreOptions) -> ScoreResult: ...', '']
    return '\n'.join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    ts = '// Generated Contract v2 HTTP wire types. Do not edit by hand.\n// Source: schema.json; numeric and semantic constraints require runtime validation.\n\n'
    ts += '\n\n'.join('export type ' + name + ' = ' + typescript(value) + ';' for name, value in SCHEMA['$defs'].items()) + '\n'
    outputs = {'contracts/index.ts': ts, 'contracts/models.py': python_types()}
    for name, content in outputs.items():
        path = ROOT / name
        if args.check:
            if not path.exists() or path.read_text(encoding="utf-8") != content:
                raise SystemExit(f'Type drift: run python3.12 scripts/generate-contract-types.py ({name})')
        else:
            path.write_text(content, encoding="utf-8")
    print('Contract v2 generated types: ' + ('in sync' if args.check else 'updated'))


if __name__ == '__main__':
    main()
