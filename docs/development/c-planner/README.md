# C 任務書：Python Planner / LLM（前兩天交付）

[共同五天計畫](../../team/README.md) · [技術規則](../../team/TECH_RULES.md) · [工作區](../../../server/planner/README.md)

## 你在做什麼

把 request 的 style、difficulty、targetBpm、focus、allowedInstruments 交給一家真實 LLM，直接產生四小節練習譜與教學說明，不需要來源或先複雜後簡化。你負責模型連線、Prompt、解析和失敗分類，不負責 HTTP、UI、評分或最後音樂規則驗證。

## 必讀

[models.py](../../../contracts/models.py) 的 PracticeRequest、PlannerResult、GenerationMetadata；[API](../../../contracts/API.md)、[規則](../../../contracts/RULES.md)、[請求](../../../contracts/examples/practice-request.json)、[候選](../../../contracts/examples/planner-candidate.json)。

## 只改這些位置

server/planner/ 與 docs/development/c-planner/。建議 service.py、prompts/、errors.py、demo.py、tests/。新增依賴/環境變數需求交 B，由 B 管 requirements 與共用配置。測試放 server/planner/tests/（加 __init__.py），不要和 D 搶共享 test_contracts.py。

## 必須維持的介面

```python
async def generate_practice(request: PracticeRequest) -> PlannerResult:
    ...
```

回傳 candidate 是解析後的 object，預期包含 pattern/explanation；generation 由你的服務填 provider/model/promptVersion，不讓模型自報。requestId 由 B 填。JSON key 保留 camelCase；Python 函式用 snake_case。

## Day 1

1. 建好 Python 環境，從共用 JSON 直接呼叫函式，不等 Server/UI。
2. 和 B 確認一家模型、可用金鑰、timeout 與費用；有依賴需求立即提出。
3. Prompt 包含曲風方向、程度、BPM、練習重點、允許鼓聲、固定四小節/4拍、量化、同拍限制與 focus 必要拍點；明確要求只輸出 PlannerCandidate JSON。
4. 完成第一次真實呼叫與解析。保留原始文字證據及 promptVersion，但不保存金鑰；無金鑰先做解析測試，不能宣稱真實連線完成。
5. 當天把可用呼叫方式交 D，開始找真實失敗，不等 Day 3。

## Day 2

- 解析正常 JSON，對非 JSON、缺少回應、拒絕、timeout、供應商錯誤分類。若支援去除 Markdown code fence，要固定規則並測試，不能任意補寫模型缺失的音符。
- 候選是 object，不用強制 cast 假裝有效；交 D 檢查。直接生成條件限定的練習，不編造歌曲來源、Sample 或工具成功。曲風品質不靠 Prompt 自查就算證明；與 D 另做人工評估。
- 使用 async provider client，或把同步阻塞呼叫移出事件迴圈；給 B 可辨識的錯誤而非所有錯誤都回空譜。
- 在 errors.py 定義 PlannerError，提供 code/message；code 僅 LLM_TIMEOUT、LLM_UNAVAILABLE、LLM_OUTPUT_INVALID，B 可依它映射。message 去除秘密，原始供應商資料不進 UI。具體類別變更先告知 B。
- 提供獨立 CLI、離線測試、真實執行紀錄及交接。

## CLI 交付要求（以下命令需你實作後才存在）

```sh
python -m server.planner.demo --request contracts/examples/practice-request.json --output /tmp/planner-result.json
```

CLI 呼叫同一個 generate_practice，不另寫第二套生成邏輯。成功 JSON 含 candidate/generation；原始文字證據另保存到不含秘密的紀錄位置並在 HANDOFF 說明。預設真實模型；缺憑證應明確失敗，不能自動回 fixture。給 B/D 確定的環境變數名稱與執行方法。

## 必要測試與驗收

- 離線替身測正常回應解析、非 JSON、缺欄位/錯誤形狀交接、provider error、timeout、模型拒絕，不能測一次付費模型就當完整測試。
- 建立 tests/__init__.py 後執行 `python -m unittest discover -s server/planner/tests -t . -v`，共享測試 `python -m unittest discover -s server/tests -t . -v`，以及 `python -m mypy`。
- 一筆真實 CLI 成功與實際模型/Prompt 版本；離線測試不當成真實模型證據。
- D 要研究的原始無效候選不可被你偷偷修成有效後覆蓋；保留前版，Prompt 改版另建紀錄。
- 函式 P0 不再拋 NotImplementedError，B 能直接 await；你不需要寫 MCP、自主挑工具或自動修正迴圈。

## Day 3–5

與 B 修接線、與 D 跑邊界案例，保留 System 1 原始失敗，再改善 Prompt。準備 2.5 分鐘生成流程說明；正式 UI 不展示未通過候選，但診斷可以引用保存的原始結果。

## 直接貼給 AI

```text
我負責 C/Planner，在自己的 codex/planner 分支，B 是專案負責人。
請讀 docs/team/README.md、docs/team/TECH_RULES.md、docs/development/c-planner/README.md 及其契約/範例，檢查 server/planner/service.py 骨架。
在我的範圍完整實作 async generate_practice、Prompt、模型串接、解析、PlannerError、CLI 和必要離線測試，不只寫建議。
先用固定選項/請求獨立開發，不等 HTTP/UI。依賴與模型設定需求交 B，不改共用契約或別組模組。
有可用憑證才執行真實模型；沒有則完成其餘工作並明確列出缺項，不造假成功。保留原始候選供 D 評估，不以 Prompt 自查取代 Verifier。
實際執行測試/mypy，交付 docs/development/c-planner/HANDOFF.md，填啟動、變數名稱、CLI、錯誤介面、真實與離線測試證據、未完成項目。
```
