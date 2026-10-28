# D 任務書：Python Verifier 與實測評估（前兩天交付）

[共同五天計畫](../../team/README.md) · [技術規則](../../team/TECH_RULES.md) · [工作區](../../../server/verifier/README.md) · [評估](../../../evaluation/README.md)

## 你在做什麼

實作一個確定性的檢查函式，判斷 AI 候選是否可用，回傳具體錯誤。你也負責建立實測證據、診斷模型失敗，讓期中有至少兩個具體案例。不是只幫其他人按測試，也不用等 C 完成才能寫程式。

## 必讀與修改範圍

讀 [Schema](../../../contracts/schema.json)、[Python 型別](../../../contracts/models.py)、[現成形狀驗證](../../../contracts/validation.py)、[全部規則](../../../contracts/RULES.md)、[範例 manifest](../../../contracts/examples/manifest.json)。

修改 server/verifier/、evaluation/、docs/school/verification/、本角色文件。建議 service.py、tests/（加 __init__.py）、evaluation/run.py。不改 C Prompt、B 路由或 A UI；共用規則變更找 B 協調。

## 必須維持的介面

```python
def validate_practice(request: PracticeRequest, candidate: object) -> ValidationResult:
    ...
```

request 由 B 先驗證，candidate 是未知 object。不要直接存取 candidate 的鍵。用 contracts.validation.validate_contract('PlannerCandidate', candidate) 先做形狀檢查，失敗轉 SCHEMA_INVALID；通過後再做語意。jsonschema 不是整個 Verifier。

## Day 1：先做 fixture 驗證

- 實作 Schema 形狀、有限數值、BPM 對 request、排序、重複事件、難度格線、最大同拍樂器數、request 樂器子集合與三種 focus 必要拍點。
- code/path/message 完全依 RULES；passed 與 errors 一致。Schema 失敗不繼續處理未知結構。
- request/candidate 不可被修改、不默默補譜、不呼叫 LLM、不做 HTTP。
- contracts/examples 的有效候選通過；manifest 裡每個無效候選至少包含 expectedValidationCode。人工候選只能證明驗證器運作，不是 AI 失敗案例。
- 和 C 索取直接呼叫方式，當天開始建立真實邊界測試，不等整合完成。

## Day 2：測試、CLI 與評估交接

- 補所有錯誤 code 的獨立測試：有效 beginner/standard、Schema 無效、錯 BPM、同拍順序、重複、beginner 0.25、過多同拍、三種 focus 缺拍、合法但未允許的樂器、subset 有效請求。不再做來源保留 Kick 檢查。
- 同時測多種語意錯誤、錯誤穩定排序/去重、JSON Pointer 正確、兩個輸入完全未修改。測未知 None/list/字串等輸入不崩潰。
- 補 CLI，讀檔後呼叫同一個 validate_practice，輸出 ValidationResult；有效 exit 0、候選無效 exit 1、CLI/請求輸入錯誤 exit 2，錯誤說明送 stderr。
- 建立三曲風 × 兩程度 × 三 focus 的測試矩陣（每格記未執行/通過/失敗，另測樂器子集合）；依實際金鑰/費用與 C 排真實呼叫，不能把未執行格子算通過。和 C 跑模型；若尚無兩例失敗，列通過結果與下一步，不杜撰紀錄。

## CLI 交付要求（需你實作後才存在）

```sh
python -m evaluation.run --request contracts/examples/practice-request.json --candidate contracts/examples/planner-candidate.json --output /tmp/validation-result.json
```

此 CLI 不呼叫模型，只驗證指定候選；真實候選由 C 產生。生成和驗證的 run/case/request 識別要在紀錄中連結，每筆候選連結其完整 v2 request，不混用測試條件。

## 真實失敗證據的流程

1. 先定需求與預期，取得 C 的真實原始模型輸出（在 Verifier 攔截前保存）。
2. 保存請求、模型/Prompt 版本、時間、原始文字、解析候選、Verifier 結果、人工預期與差異，去除秘密。
3. 區分「生成失敗」「驗證是否檢出」「UI 是否拒絕播放」；攔截成功不是生成成功。
4. 嘗試初學者限制、focus 拍點、樂器子集合、速度/拍數限制等案例；都通過就如實記通過並擴充情境。測試分布和限制寫清楚，不故意捏造輸出。
5. Rock/Funk/Hip-hop 的曲風適切性不靠格式或另一個模型自評就算通過；另列人工評估人、理由與限制，說明 v2 沒有 swing/microtiming。

實際紀錄在 evaluation/records，人工 fixtures 在 evaluation/fixtures，共用原件不隨意改。docs/school/verification 寫報告分析與證據連結，不複製偽造執行結果。

## 驗收

提供完整 validate_practice、模組測試、可用 CLI、評估清單、已有真實紀錄、HANDOFF.md。建立 tests/__init__.py 後執行 `python -m unittest discover -s server/verifier/tests -t . -v`、`python -m unittest discover -s server/tests -t . -v`、`python -m mypy`。Day 2 模組可交付，即使模型尚無兩例失敗也要明確回報；Day 3–4 持續和 C 完成真實案例，不能壓到最後。

## Day 3–5

你負責診斷真實接線/邊界差異、協助模組原作者修正，不包辦四人的測試。Day 4 整理至少兩個真實失敗與 MCP/Verifier 改善對照；Day 5 準備英文 2 分鐘診斷及問答。期中不需實作 LLM Verifier Agent 或自動修正循環。

## 直接貼給 AI

```text
我負責 D/Verifier，在 codex/verifier 分支，B 是專案負責人。
請讀 docs/team/README.md、docs/team/TECH_RULES.md、docs/development/d-verifier/README.md、contracts/RULES.md、Schema、models.py 和 validation.py。
在我的範圍完整實作純函式 validate_practice、全部確定性規則、必要測試、evaluation.run CLI 與評估紀錄格式，不只寫報告。
先用共用有效/無效 fixtures 開發，不等 Planner。未知候選先驗 Schema，不修改輸入、不呼叫 LLM、不替模型補譜。
執行 unittest/mypy 與 CLI；真實失敗必須來自 C 的實際模型執行。缺證據就如實記錄，不能用人工 fixture 假冒。
交付 docs/development/d-verifier/HANDOFF.md，附命令、驗證結果、已有真實證據、缺項及需要 C/B 配合的具體事項。
```
