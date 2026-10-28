# B 任務書：你負責的 Server、資料與整合

[共同五天計畫](../../team/README.md) · [技術規則](../../team/TECH_RULES.md) · [工作區](../../../server/README.md)

## 你的責任

你是 B，也是整合協調人。前兩天完成可接線的 Python API、曲風/重點選項、錯誤映射與模組注入；後三天協調接上 A/C/D。不要把 C 的 Prompt 或 D 的語意驗證全部接手。

## 必讀

[API](../../../contracts/API.md)、[Python 型別](../../../contracts/models.py)、[Schema 驗證](../../../contracts/validation.py)、[規則](../../../contracts/RULES.md)、[範例](../../../contracts/examples/README.md)、[現有架構](../architecture.md)。

## 修改範圍

server/api/、server/data/、server/scoring/、server/__main__.py（建議入口）、server/tests/ 共享整合測試、Python requirements、mypy.ini。維護 contracts，不改 C/D 內部邏輯或 A 元件；新增 npm proxy 需求交 A。共用例外需求先與 C 協議。

## Day 1：先讓模組有地方接

1. 選一套 Python HTTP 框架，登記依賴與啟動方式。只建立一個服務，目標 127.0.0.1:8000；入口建議 python -m server，實作前這不是現成命令。
2. 選項載入獨立函式：從受控設定讀三曲風、兩程度、三 focus，驗證 OptionsResponse、ID 完整不重複，requiredInstrument 與 RULES 一致。不再需要歌曲資料或檔案路徑。
3. GET /api/practice-options 真實列出選項；先沿用 options-response fixture 作設定，不需要任意歌曲搜尋或 MIDI 解析。
4. POST /api/generate-practice 驗證 v2 請求、選項 ID 與 focus/allowedInstruments 相容，再 await generate_practice(request)、呼叫 validate_practice(request, candidate)、封裝回應。無效組合在付費前回 400。
5. 依賴注入讓 route 測試能使用 fake Planner/Verifier，不在正式服務隱藏換成假生成。未接上的 NotImplementedError 回安全失敗，不能回人工成功。
6. 和 C 訂模型/環境變數，及早處理金鑰；和 A 確認 /api proxy。不要等 Day 3 才告知連接方法。

## Day 2：穩定交接

- POST 路由映射 400/422/503/504/500，帶 requestId、合法的 clientRequestId；錯誤不洩漏秘密或 stack trace。
- 成功必須經 D passed=true，candidate 的 pattern/explanation 合法才可回傳；原請求回顯與中繼資料由服務填，不信任模型自報。
- 請求大小、timeout、同步 SDK 不阻塞 async、日誌/原始模型證據保存方式都要明確。
- 補 server/README 真實環境、啟動命令、供 A 使用的 URL、模型變數名稱及未完成項目。
- 提交 API/整合測試與 HANDOFF.md。C/D 未合併時提供可注入的測試替身，不修改其模組代填假邏輯。

## 最低路由測試矩陣

列選項；合法生成；無效 JSON/欄位；未知曲風/focus；focus/鼓聲衝突；v1 舊請求；C timeout/unavailable/output invalid；D Schema/語意失敗；真實成功不含原始供應商秘密；驗證失敗不能變成功。測試使用注入替身，不需付費 API；真實 LLM 接線另作整合紀錄。

## P1：評分

依 RULES 的一對一 greedy 配對實作 server/scoring/service.py 與 POST /api/score，測完全正確、全漏、額外敲擊、錯樂器、同拍多樂器與窗邊界。沒有命中 meanAbsoluteOffsetMs=null。先穩定 P0；若 Day 4 評分拖累展示，由你明確延後 P1，不要求 A 寫第二套評分。

## Day 3–5 整合

Day 3 合併小 PR，逐項串接真實 API→Planner→Verifier→UI；各組修自己問題。Day 4 跑錯誤與重播測試、確認至少兩筆真實失敗證據、決定 P1 是否展示。Day 5 凍結、全流程啟動、英文架構簡報與備援。

MCP 交付是 docs/school/mcp 的工具/資料來源/錯誤藍圖，不是另開完整 MCP Server。你提供 2 分鐘架構說明，與 D 核對工具如何攔截真實問題。

## 直接貼給 AI

```text
我負責 B/Server，也是專案負責人。在 codex/server-data 分支。
請依 docs/team/README.md 的「兩天開發、三天整合」計畫及 docs/development/b-server/README.md 實作 Python P0。
先讀 TECH_RULES、contracts/API.md、models.py、validation.py、RULES.md，檢查現有骨架。
完成曲風/練習選項、請求相容性檢查、唯一 HTTP 入口、生成路由、錯誤映射、可注入 Planner/Verifier 與路由測試。
C/D 未完成時只能在測試明確注入替身，不在正式路由假成功；不要改寫 C/D 的模組或 A 的 UI。
同步維護共用依賴、啟動命令與 API 文件，提出跨組需求。P0 通過後才做評分 P1。
執行 Python unittest/mypy 及受影響契約檢查，交付 docs/development/b-server/HANDOFF.md，清楚區分測試替身、真實模型與尚未完成的接線。
```
