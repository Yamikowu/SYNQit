from __future__ import annotations
import json
import tempfile
import unittest
from pathlib import Path
from typing import cast
from unittest.mock import Mock
import httpx
from contracts.models import ValidatePractice
from contracts.validation import validate_contract
from server.api.app import create_app
from server.planner.service import PlannerError
from server.verifier.service import validate_practice

ROOT=Path(__file__).resolve().parents[2]
class ChatTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.directory=Path(self.temp.name)
        self.request=json.loads((ROOT/'contracts/examples/interpretation-request.json').read_text(encoding='utf-8'))
        self.request['verify']=False
        self.candidate=json.loads((ROOT/'contracts/examples/planner-candidate.json').read_text(encoding='utf-8'))
        self.output: object={'reply':'這是模型對話回覆','request':self.request['defaults'],'candidate':self.candidate}
        self.calls=0
        self.verifier=Mock(side_effect=validate_practice)
    async def send(self, content: str | None=None) -> httpx.Response:
        def transport(_s: str,_u: str,_g: object,_t: float) -> str:
            self.calls+=1
            if isinstance(self.output,Exception):raise self.output
            return json.dumps(self.output,ensure_ascii=False)
        app=create_app(records_dir=self.directory,chat_transport=transport,verifier=cast(ValidatePractice,self.verifier))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
            response=await client.post('/api/chat-practice',content=content) if content is not None else await client.post('/api/chat-practice',json=self.request)
        validate_contract('ChatPracticeSuccess' if response.json()['ok'] else 'ApiFailure',response.json())
        return response
    async def test_exact_edits_and_source_loop(self) -> None:
        prior = {**self.request["defaults"], "focus": "kick_coordination"}
        chart = self.candidate["pattern"]
        self.request.update(verify=True, currentPractice={"requestId":"a"*32, "request":prior,
                            "candidateJson":json.dumps(self.candidate), "verification":"passed"})
        self.request["inputText"] = "降到70 BPM，其他保持一樣"
        tempo = (await self.send()).json()
        self.assertEqual(json.loads(tempo["candidateJson"])["pattern"], {**chart, "bpm":70})
        self.request["inputText"] = "小鼓少一點"
        reduced = json.loads((await self.send()).json()["candidateJson"])["pattern"]["events"]
        other = [e for e in chart["events"] if e["instrumentId"] != "snare"]
        self.assertEqual(other, [e for e in reduced if e["instrumentId"] != "snare"])
        self.assertGreater(len(reduced), len(other))
        self.assertLess(len(reduced), len(chart["events"]))
        self.request.pop("currentPractice")
        self.request.update(referencePattern=chart, practiceTargetIndices=[0], inputText="單練大鼓")
        sampled = (await self.send()).json()
        loop = json.loads(sampled["candidateJson"])["pattern"]
        self.assertEqual({e["instrumentId"] for e in loop["events"]}, {"kick"})
        self.assertEqual(loop["events"], [dict(e, beat=e["beat"]+bar*4) for bar in range(4)
                         for e in chart["events"] if e["beat"] < 4 and e["instrumentId"] == "kick"])
        self.assertEqual(self.calls, 0)

    async def test_disabled_d_one_call_and_unchanged_invalid_candidate_preview(self) -> None:
        self.output={'reply':'先看看這個結果','request':self.request['defaults'],'candidate':{'bad':'unmodified'}}
        response=await self.send();data=response.json()
        self.assertEqual(response.status_code,200);self.assertEqual(data['verification'],'skipped')
        self.assertEqual(json.loads(data['candidateJson']),{'bad':'unmodified'})
        self.verifier.assert_not_called();self.assertEqual(self.calls,1)
        folder=self.directory/data['requestId']
        self.assertEqual(json.loads((folder/'chat-input.json').read_text(encoding='utf-8'))['inputText'],self.request['inputText'])
        self.assertTrue((folder/'raw-chat.json').exists())
    async def test_d_enabled_pass_and_reject_keep_reply(self) -> None:
        self.request['verify']=True
        good=(await self.send()).json();self.assertEqual(good['verification'],'passed')
        self.output={'reply':'有問題的生成','request':self.request['defaults'],'candidate':{'bad':1}}
        bad=(await self.send()).json();self.assertEqual(bad['verification'],'rejected');self.assertEqual(bad['reply'],'有問題的生成')
        self.assertFalse(bad['validation']['passed']);self.assertEqual(self.verifier.call_count,2)

    async def test_missing_backbeat_is_repaired_without_replacing_model_events(self) -> None:
        self.request['verify'] = True
        events = self.candidate['pattern']['events']
        remaining = [event for event in events if not (event['instrumentId'] == 'snare' and event['beat'] in (3, 7, 11, 15))]
        self.candidate['pattern']['events'] = remaining
        data = (await self.send()).json()
        self.assertEqual(data['verification'], 'passed')
        self.assertEqual(data['repair'], {'addedEventCount': 4})
        final = json.loads(data['candidateJson'])['pattern']['events']
        self.assertTrue(all(event in final for event in remaining))
        self.assertEqual([event['beat'] for event in final if event not in remaining], [3, 7, 11, 15])
        folder = self.directory / data['requestId']
        self.assertEqual(json.loads((folder / 'candidate.json').read_text())['candidate']['pattern']['events'], remaining)
        self.assertFalse(json.loads((folder / 'focus-repair.json').read_text())['originalValidation']['passed'])
        self.assertEqual(self.calls, 1)
    async def test_clarification_is_normal_model_reply_no_separate_interpreter(self) -> None:
        self.output={'reply':'八小節鋼琴超出能力，要改成四小節鼓譜嗎？'}
        response=await self.send();self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()['verification'],'none');self.assertNotIn('candidateJson',response.json())
        self.verifier.assert_not_called();self.assertEqual(self.calls,1)
    async def test_invalid_json_empty_text_and_id_mismatch_no_model(self) -> None:
        self.assertEqual((await self.send('{')).status_code,400)
        self.request['inputText']='  ';self.assertEqual((await self.send()).status_code,400)
        self.request['inputText']='Funk';self.request['clientRequestId']='wrong';self.assertEqual((await self.send()).status_code,400)
        self.assertEqual(self.calls,0)
    async def test_provider_error_and_bad_output_are_distinct(self) -> None:
        self.output=PlannerError('LLM_UNAVAILABLE','PRIVATE',raw_response='PRIVATE',generation={'provider':'test','model':'test','promptVersion':'test'})
        response=await self.send();self.assertEqual(response.status_code,503);self.assertNotIn('PRIVATE',response.text)
        self.output={'reply':'hello','candidate':{}}
        response=await self.send();self.assertEqual(response.status_code,422);self.assertEqual(response.json()['error']['code'],'LLM_OUTPUT_INVALID')
    async def test_null_candidate_is_a_conversational_reply(self) -> None:
        self.output={'reply':'請描述你想練的節奏。','request':None,'candidate':None}
        data=(await self.send()).json();self.assertEqual(data['verification'],'none');self.verifier.assert_not_called()

    async def test_record_failure_never_reports_success(self) -> None:
        from unittest.mock import patch
        with patch('server.api.chat.write_record',side_effect=OSError('disk full')):
            response=await self.send()
        self.assertEqual(response.status_code,500);self.assertEqual(self.calls,0)

    async def test_timeout_keeps_late_evidence_without_late_success(self) -> None:
        import asyncio
        import threading
        release=threading.Event()
        def slow(_s: str,_u: str,_g: object,_t: float) -> str:
            release.wait(1)
            return json.dumps(self.output)
        app=create_app(records_dir=self.directory,timeout=0.005,chat_transport=slow)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
            response=await client.post('/api/chat-practice',json=self.request)
            self.assertEqual(response.status_code,504)
            release.set()
            folder=self.directory/response.json()['requestId']
            for _ in range(100):
                if (folder/'late-result.json').exists():break
                await asyncio.sleep(0.005)
            self.assertTrue((folder/'raw-chat.json').exists());self.assertTrue((folder/'late-result.json').exists())
            self.assertFalse((folder/'chat-response.json').exists())

    async def test_offline_d_uses_resolved_request_not_defaults(self) -> None:
        from evaluation.verify_record import verify_saved_generation
        resolved={**self.request['defaults'],'targetBpm':90}
        candidate={**self.candidate,'pattern':{**self.candidate['pattern'],'bpm':90}}
        self.output={'reply':'90 BPM','request':resolved,'candidate':candidate}
        data=(await self.send()).json()
        result=verify_saved_generation(data['requestId'],self.directory)
        self.assertTrue(result['passed'])

    async def test_saved_chat_original_is_readable_without_another_model_call(self) -> None:
        from server.api.responses import inspect_response
        data=(await self.send()).json()
        inspected=inspect_response(self.directory,data['requestId'])
        self.assertIn('這是模型對話回覆',inspected['rawModelText'])
        self.assertEqual(inspected['stage'],'generation');self.assertEqual(self.calls,1)

    async def test_advice_reference_pattern_reaches_the_model(self) -> None:
        self.request['verify'] = True
        reference = {**self.candidate['pattern'], 'bpm': 100,
                     'events': [{'beat': 0, 'instrumentId': 'kick', 'velocity': 90}]}
        self.request['referencePattern'] = reference
        captured = []

        def transport(_system: str, user: str, _generation: object, _timeout: float) -> str:
            captured.append(json.loads(user))
            return json.dumps(self.output)

        app = create_app(records_dir=self.directory, chat_transport=transport)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test') as client:
            response = await client.post('/api/chat-practice', json=self.request)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['verification'], 'passed')
        self.assertEqual(len(captured), 1)
        self.assertEqual(captured[0]['referencePattern'], reference)
        self.assertNotIn('currentPractice', captured[0])

    async def test_g4_single_snare_request_stops_before_using_inherited_kick_and_hihat_targets(self) -> None:
        evidence = json.loads((ROOT / "docs/team/驗證/資料/最新實測-去敏資料.json").read_text(encoding="utf-8"))
        reference, g4 = (next(item for item in evidence["generations"] if item["label"] == label)
                         for label in ("G2", "G4"))
        delta = g4["modelDeltaFromReference"]
        self.assertFalse(delta["added"])
        candidate = {**reference["pattern"], "events": [
            event for event in reference["pattern"]["events"]
            if [event["beat"], event["instrumentId"]] not in delta["removed"]
        ]}
        self.output = {"reply": "已修改原譜", "request": self.request["defaults"],
                       "candidate": {"pattern": candidate, "explanation": "刪減大鼓"}}
        self.request.update(verify=True, inputText=g4["inputText"], referencePattern=reference["pattern"],
                            referenceDifficulty=reference["difficulty"],
                            practiceTargetIndices=[event["eventIndex"] for event in g4["targets"]])

        response = await self.send()
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["verification"], "none")
        self.assertNotIn("candidateJson", body)
        self.assertIn("單練小鼓", body["reply"])
        self.assertIn("分級練習", body["reply"])
        self.assertEqual(self.calls, 0)
        self.verifier.assert_not_called()
        outcome = json.loads((self.directory / body["requestId"] / "outcome.json").read_text(encoding="utf-8"))
        self.assertFalse(outcome["modelCalled"])

    async def test_advice_generation_keeps_difficulty_and_checks_the_cited_drum_in_its_bar(self) -> None:
        self.request.update(verify=True, inputText='改編大鼓練習', referenceDifficulty='advanced',
                            practiceTargetIndices=[0])
        self.candidate['pattern']['events'].append({'beat': 15.75, 'instrumentId': 'kick', 'velocity': 80})
        self.request['referencePattern'] = json.loads(json.dumps(self.candidate['pattern']))

        raw = await self.send()
        same = raw.json()
        self.assertEqual(same['request']['difficulty'], 'advanced')
        self.assertEqual(same['verification'], 'passed')
        self.assertIn('鄰近拍點', same['reply'])
        self.assertTrue((self.directory / same['requestId'] / 'targeted-practice-repair.json').exists())

        events = self.candidate['pattern']['events']
        events.insert(2, {'beat': .25, 'instrumentId': 'hihat', 'velocity': 80})
        unrelated = (await self.send()).json()
        unrelated_events = json.loads(unrelated['candidateJson'])['pattern']['events']
        self.assertIn({'beat': .25, 'instrumentId': 'hihat', 'velocity': 80}, unrelated_events)
        self.assertTrue(any(event['beat'] % 1 != 0 and event['beat'] < 4 and event['instrumentId'] == 'kick'
                            for event in unrelated_events))
        events.insert(2, {'beat': .25, 'instrumentId': 'kick', 'velocity': 80})
        targeted = (await self.send()).json()
        self.assertEqual(targeted['verification'], 'passed')
        self.assertEqual(targeted['request']['difficulty'], 'advanced')

        del events[0]
        missing_hit = (await self.send()).json()
        self.assertEqual(missing_hit['validation']['errors'][0]['code'], 'PRACTICE_TARGET_NOT_CHANGED')
        self.request['practiceTargetIndices'] = [191]
        self.assertEqual((await self.send()).status_code, 400)

    async def test_fill_followup_edits_selected_bar_on_current_chart_grid(self) -> None:
        self.request.update(verify=True, inputText="過門之類的", history=[
            {"requestId": "a"*32, "inputText": "在第二節加變化", "reply": "已修改。"}])
        for difficulty in ("beginner", "advanced"):
            settings = {**self.request["defaults"], "style": "funk", "targetBpm": 90, "difficulty": difficulty}
            source = {**self.candidate["pattern"], "bpm": 90}
            self.request["currentPractice"] = {"verification": "passed", "requestId": "b"*32, "request": settings,
                                               "candidateJson": json.dumps({**self.candidate, "pattern": source})}
            body = (await self.send()).json()
            self.assertEqual(body["verification"], "passed")
            self.assertEqual(body["request"], settings)
            pattern = json.loads(body["candidateJson"])["pattern"]
            self.assertEqual(pattern["bpm"], 90)
            added = [e for e in pattern["events"] if e not in source["events"]]
            self.assertEqual(len(added), 2)
            self.assertTrue(all(6 <= e["beat"] < 8 for e in added))
            self.assertTrue(all(e in pattern["events"] for e in source["events"]))
            if difficulty == "beginner":
                self.assertTrue(all(e["beat"] % 0.5 == 0 for e in added))
        self.assertEqual(self.calls, 0)

    async def test_another_version_actually_changes_a_duplicate_and_changed_revision_can_pass(self) -> None:
        self.request['verify'] = True
        self.request['inputText'] = '換個版本'
        self.request['defaults']['difficulty'] = 'standard'
        self.candidate['pattern']['events'].append({'beat': 15.75, 'instrumentId': 'hihat', 'velocity': 80})
        self.request['currentPractice'] = {'requestId': 'a' * 32, 'verification': 'passed',
                                           'candidateJson': json.dumps(self.candidate)}
        revised = (await self.send()).json()
        self.assertEqual(revised['verification'], 'passed')
        self.assertGreater(len(json.loads(revised['candidateJson'])['pattern']['events']), len(self.candidate['pattern']['events']))
        self.candidate['pattern']['events'].append({'beat': 15.5, 'instrumentId': 'kick', 'velocity': 80})
        self.candidate['pattern']['events'].sort(key=lambda event: (
            event['beat'], ('kick', 'snare', 'hihat').index(event['instrumentId'])))
        self.assertEqual((await self.send()).json()['verification'], 'passed')

    async def test_fresh_composition_compares_with_displayed_chart_even_after_repair(self) -> None:
        self.request['verify'] = True
        self.request['inputText'] = '給我的有挑戰性的funk beat bpm90'
        self.request['defaults'].update(style='funk', difficulty='advanced', targetBpm=90)
        self.candidate['pattern']['bpm'] = 90
        self.request['history'] = []
        first = (await self.send()).json()
        self.assertEqual(first['verification'], 'passed')
        prior = json.loads(first['candidateJson'])['pattern']
        self.request['previousPattern'] = {**prior, 'bpm': 80}
        second = (await self.send()).json()
        self.assertEqual(second['verification'], 'passed')
        new = json.loads(second['candidateJson'])['pattern']
        self.assertEqual(new['bpm'], 90)
        previous_hits = {(event['beat'], event['instrumentId']) for event in prior['events']}
        new_hits = {(event['beat'], event['instrumentId']) for event in new['events']}
        self.assertTrue(new_hits - previous_hits)

    async def test_challenging_groove_requires_audible_variation_even_if_the_model_uses_standard(self) -> None:
        self.request['verify'] = True
        self.request['inputText'] = '來點有難度的節奏'
        self.request['defaults']['difficulty'] = 'standard'
        repeated = (await self.send()).json()
        self.assertEqual(repeated['request']['difficulty'], 'advanced')
        self.assertEqual(repeated['verification'], 'passed')
        self.assertEqual(repeated['repair'], {'addedEventCount': 2})
        self.assertIn('非整拍', repeated['reply'])
        self.candidate['pattern']['events'].append({'beat': 15.75, 'instrumentId': 'kick', 'velocity': 80})
        varied = (await self.send()).json()
        self.assertEqual(varied['verification'], 'passed')
        self.assertEqual(varied['request']['difficulty'], 'advanced')
        self.request['inputText'] = '再難一點'
        self.request['currentPractice'] = {'requestId': varied['requestId'], 'verification': 'passed',
                                           'candidateJson': varied['candidateJson']}
        revised = (await self.send()).json()
        self.assertEqual(revised['verification'], 'passed')
        self.assertEqual(revised['repair'], {'addedEventCount': 2})
        self.assertNotEqual(revised['candidateJson'], varied['candidateJson'])

    async def test_advanced_generation_sorts_events_and_rechecks_required_hits(self) -> None:
        self.request['verify'] = True
        self.request['inputText'] = '來點有難度的節奏'
        events = [event for event in self.candidate['pattern']['events'] if event['instrumentId'] != 'snare']
        events.append({'beat': .75, 'instrumentId': 'kick', 'velocity': 80})
        self.candidate['pattern']['events'] = events
        response = (await self.send()).json()
        self.assertEqual(response['verification'], 'passed')
        self.assertEqual(response['repair'], {'addedEventCount': 8})
        final = json.loads(response['candidateJson'])['pattern']['events']
        self.assertEqual([event['beat'] for event in final], sorted(event['beat'] for event in final))

    async def test_history_and_current_practice_reach_one_model_call(self) -> None:
        captured: list[str] = []
        self.request['inputText']='降到70 BPM'
        self.request['history']=[{'requestId':'a'*32,'inputText':'做個80 BPM Rock','reply':'已建立80 BPM'}]
        self.request['currentPractice']={'requestId':'a'*32,'request':self.request['defaults'],'candidateJson':json.dumps(self.candidate),'verification':'skipped'}
        def transport(_s: str,user: str,_g: object,_t: float) -> str:
            captured.append(user)
            return json.dumps(self.output,ensure_ascii=False)
        app=create_app(records_dir=self.directory,chat_transport=transport)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://test') as client:
            response=await client.post('/api/chat-practice',json=self.request)
        self.assertEqual(response.status_code,200);self.assertEqual(len(captured),1)
        context=json.loads(captured[0]);self.assertEqual(context['history'],self.request['history']);self.assertEqual(context['currentPractice'],self.request['currentPractice'])
        saved=json.loads((self.directory/response.json()['requestId']/'chat-input.json').read_text(encoding='utf-8'))
        self.assertEqual(saved['history'],self.request['history'])

    async def test_malformed_or_oversized_context_never_calls_model(self) -> None:
        self.request['history']=[{'requestId':'a'*32,'inputText':'x','reply':'x'}]*7
        self.assertEqual((await self.send()).status_code,400)
        self.request['history']=[{'requestId':'a'*32,'inputText':'中'*2000,'reply':'文'*4000}]*6
        self.assertEqual((await self.send()).status_code,400)
        self.assertEqual(self.calls,0)
