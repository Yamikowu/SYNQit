"""Cross-language fixture and schema checks, not live AI or completed business tests."""
import json
import unittest
from pathlib import Path
from typing import cast, get_type_hints

from contracts import models

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError

from contracts.models import GeneratePractice, ScorePerformance, ValidatePractice
from contracts.validation import load_schema, validate_contract
from server.planner.service import generate_practice
from server.scoring.service import score_performance
from server.verifier.service import validate_practice

# Mypy verifies all three team's Python signatures match the shared interfaces.
generate_interface: GeneratePractice = generate_practice
validate_interface: ValidatePractice = validate_practice
score_interface: ScorePerformance = score_performance

ROOT = Path(__file__).resolve().parents[2]


class ContractTests(unittest.TestCase):
    def test_schema_and_all_manifest_examples(self) -> None:
        schema = load_schema()
        Draft202012Validator.check_schema(schema)
        examples = ROOT / "contracts" / "examples"
        entries = json.loads((examples / "manifest.json").read_text(encoding="utf-8"))
        for entry in entries:
            with self.subTest(file=entry["file"]):
                value = json.loads((examples / entry["file"]).read_text(encoding="utf-8"))
                if entry["schemaValid"]:
                    validate_contract(entry["definition"], value)
                else:
                    with self.assertRaises(ValidationError):
                        validate_contract(entry["definition"], value)

    def test_backend_score_response_matches_score_fixture(self) -> None:
        examples = ROOT / "contracts" / "examples"
        result = json.loads((examples / "score-result.json").read_text(encoding="utf-8"))
        response = json.loads((examples / "score-success.json").read_text(encoding="utf-8"))
        self.assertEqual(response["result"], result)
        validate_contract("ScoreResponse", response)

    def test_python_wire_fields_match_schema(self) -> None:
        definitions = cast(dict[str, dict[str, object]], load_schema()["$defs"])
        for name, definition in definitions.items():
            with self.subTest(definition=name):
                python_type = getattr(models, name)
                if definition.get("type") == "object":
                    self.assertEqual(set(get_type_hints(python_type)), set(cast(dict[str, object], definition["properties"])))

    def test_v2_rejects_source_requests_and_invalid_options(self) -> None:
        request = json.loads((ROOT / "contracts/examples/practice-request.json").read_text(encoding="utf-8"))
        invalid_changes: list[dict[str, object]] = [{"version": 1}, {"songId": "old-song"}, {"sourceVersion": "1"}, {"style": "unknown"}, {"focus": "unknown"}, {"allowedInstruments": []}, {"allowedInstruments": ["kick", "kick"]}]
        for changes in invalid_changes:
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                validate_contract("PracticeRequest", {**request, **changes})
        response = json.loads((ROOT / "contracts/examples/generation-success.json").read_text(encoding="utf-8"))
        self.assertEqual(response["version"], 2)
        self.assertEqual(response["request"], request)
        self.assertEqual(response["clientRequestId"], request["clientRequestId"])
        self.assertEqual(response["pattern"]["version"], 1)

    def test_non_finite_numbers_are_rejected(self) -> None:
        for value in [float("nan"), float("inf"), float("-inf")]:
            with self.subTest(value=value), self.assertRaises(ValidationError):
                validate_contract("PerformanceEvent", {"instrumentId": "kick", "timeMs": value})

    def test_boundaries_and_additional_properties(self) -> None:
        request = cast(dict[str, object], json.loads((ROOT / "contracts/examples/practice-request.json").read_text(encoding="utf-8")))
        for bpm in [39, 201, 80.5, True]:
            with self.subTest(bpm=bpm), self.assertRaises(ValidationError):
                validate_contract("PracticeRequest", {**request, "targetBpm": bpm})
        for bpm in [40, 200]:
            validate_contract("PracticeRequest", {**request, "targetBpm": bpm})
        with self.assertRaises(ValidationError):
            validate_contract("PracticeRequest", {**request, "apiKey": "not-allowed"})
        with self.assertRaises(ValidationError):
            validate_contract("ValidationResult", {"passed": False, "errors": []})
        with self.assertRaises(ValueError):
            validate_contract("NotAContract", {})


if __name__ == "__main__":
    unittest.main()
