# B Server／期中整合交接

> 2026-11-01：依使用者要求加入 [對話累積、本機保存與上下文](CONVERSATION.md)，支援接續修改與回看每段律動。

> 最新文字入口已改為 [直接對話生成](CHAT_ENTRY.md)：一次模型呼叫回覆與生成，不再先理解／確認；舊自然語言兩階段說明保留作歷史。D 僅控制生成後檢查。

> 最新補記：已加入單一 [LLM 對話與回應查閱](MODEL_RESPONSES.md)。OpenRouter key 已在本機提供，但本輪真實請求回報 429；下方「尚缺 key」是較早狀態。

> OpenRouter 串接補記（2026-10-31）：已新增正式供應商、固定免費 Gemma 模型與零價格限制，Gemini 保留。本機尚缺 OpenRouter key，未宣稱已真實生成，見 [設定與測試](OPENROUTER.md)。

> D 實驗開關（2026-10-31）：已新增可切回的未驗證模式，僅觀察文字／格式預覽、不播放；原正式主線不變，使用與事後補驗見 [D_EXPERIMENT](D_EXPERIMENT.md)。

> 自然語言擴充（2026-10-31）：已完成「理解 → 確認 → 原生成／D／UI」；本輪本機已有憑證並完成真實正常／缺項／矛盾／不支援驗收，詳見 [自然語言交接](NATURAL_LANGUAGE.md)。下方缺憑證文字為初次整合歷史，非目前狀態。

2026-10-31（Asia/Taipei）。整合操作者：B 工作／Codex；分支 `codex/midterm-integration`。程式已完成，完整新增真實模型 E2E **待憑證**。未推送、未合回 main。

## 來源與介面

從 main `814906d` 建分支，依序以 merge commit 保留 #1 `7e8c376`、#2 `0db50ac`、#3 `c5c6efe`。原 main／syu／Gua／codex/planner 分支未修改。A／C 舊 HANDOFF 中「尚未建立 PR」等資訊保留作歷史，當前狀態以本頁為準。

B 新增 FastAPI app factory `server.api.app.create_app`、唯一入口 `python -m server`、受控選項與證據關聯；正式預設直接呼叫 C／D，沒有人工成功 fallback。HTTP 只提供 GET `/api/practice-options` 與 POST `/api/generate-practice`；score 保留骨架。Contract Schema／型別／Protocol 未變，共用 validation 只補 UTF-8。

D 交接的同 code/path 合併、無效 request 拋 ValueError、Schema 首錯停止、JSON Pointer 字串排序均予採用，未放寬規則。C 無候選訊息改為固定安全文字，完整回應留 raw_response。

## 啟動

在專案根目錄使用 Python 3.12／Node 24.22.1：

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements-dev.txt
cp .env.example .env
# 只在本機 .env 填 GEMINI_API_KEY，不提交、不貼聊天。
python -m server
```

Windows 使用 `py -3.12 -m venv .venv`、`.venv\Scripts\activate`，其餘 python 命令相同。另一個終端：

```sh
npm ci
npm run dev
```

開啟 `http://127.0.0.1:5173` → Practice。`.env.example` 設定 http 模式及 proxy `http://127.0.0.1:8000`；Vite／後端設定變更後重啟。後端只綁 loopback，不開放 CORS；本機走同源 proxy。建置部署時需由網站反向代理 `/api`，本輪未部署。

程序環境優先於 `.env`。provider 預設 gemini，model／prompt 沿用 C。`SYNQIT_LLM_TIMEOUT` 為每次供應商連線期限，預設 30 秒；`SYNQIT_GENERATION_TIMEOUT` 是 B 總期限，預設 130 秒。兩者須正有限數值，錯誤設定啟動時拒絕。C 既有最多四次 5xx 重試保留，沒有候選自動修正。

## 證據與期限

`evaluation/records/<requestId>/` 保存 request、C 的唯一 raw 檔、檢查前 candidate snapshot、outcome（狀態／耗時／validation），供應商錯誤也保存 C generation。以 ContextVar 隔離同時請求，不改 PlannerResult。已知後端 key 在序列化紀錄時去敏，request header／stack 不寫入；未知敏感內容仍須分享前檢視。

證據保存失敗回 500，不回假成功。socket/to_thread 呼叫不能硬中止：B 總期限到先回 504，背景結果另寫 `late-result`／`late-error` 並標記不交付。UI 取消不保證供應商停止或免計費；A 的 AbortController／序號負責拒絕過期結果。HTTP handler 若被取消也保留後續證據，不會送晚到成功。

## 已實跑的驗證

| 命令／操作 | 結果與證明範圍 |
|---|---|
| `npm run contracts:check` | 通過：26 definitions、16 fixtures |
| `npm test` | 58 tests 通過；Web Audio／HTTP 替身與 jsdom，不等於真實生成 |
| `npm run build` | 通過 |
| `python scripts/generate-contract-types.py --check` | in sync，生成型別未變 |
| `python -m unittest discover -s server -t . -v` | 53 tests 通過：共用 6、C 9、D 24、B 14 |
| `python -m mypy` | 通過（25 source files） |
| 關閉 Python UTF-8 mode、C locale、EncodingWarning 當錯誤 | 最終 53 tests 及型別產生器檢查全過；不是 Windows 實機證據 |
| `python -m evaluation.verify_records` | baseline 6 拒絕、strict 7 通過、另 1 供應商失敗；歷史真實證據重驗 |
| Postman 1.74.0 本機模擬 | 真實 C urllib → 模擬 → B；422／503／504 全過，非真實模型證據 |
| IAB 瀏覽器＋真實 B HTTP | 選項載入、缺 key 的 503 錯誤、手動重試新 requestId、播放停用；無人工 fallback |
| IAB 人工模式（獨立 5174） | 譜面、啟用聲音、播放中狀態、重播、停止、切頁返回不自動播放；無聽感量測 |

B 路由測試含 request 衝突不呼叫 C、解析／D 拒絕、模型錯誤映射、去敏、未知錯誤、證據失敗、deadline 晚到結果與 options 故障。A 原有測試含取消、晚到成功／錯誤、重播與失焦清理。

供應商模擬重現（需安裝 Postman CLI 1.74.0）：

```sh
postman simulation run postman/simulations/provider.sim.yaml --port 4501 --no-history --output ndjson
# 另一終端，使用本機 dummy key，不讀真實供應商
python -m server.tests.provider_simulation
```

只有 C 的 HTTP 依賴被替代，B/C 真實程式均執行。未發布 workspace、mock 或 simulation。

## 證據索引與未完成

- [Verification Log v1.0](../../school/verification/VERIFICATION_LOG.md)：兩個真實失敗、原件／D 結果／改善對照與分母。
- [MCP／多代理藍圖](../../school/mcp/BLUEPRINT.md)：工具與角色／兩輪修正上限／終止／權限，僅設計。
- [供應商模擬結果](evidence/provider-simulation.json)、[缺憑證真實 UI 畫面](evidence/missing-credentials-ui.png)。兩筆對應 records 是缺憑證操作錯誤，未呼叫模型。
- **外部缺口：**本機無 `.env`／Gemini／OpenAI key；無新增真實模型→D→UI→播放成功驗收，延遲 KPI 也尚無有效生成樣本。需設定本機 key 後依啟動步驟完成並記錄，不可用上述人工模式替代。
- 待另一位組員重現、實際聽感與重播停止聽感、真實 Windows 驗證、瀏覽器失焦／過期回應完整操作、備援錄影及英文彩排。React 與老師純 Python UI 指引差異仍待老師確認，不宣稱獲准。
- npm ci 仍回報既有依賴樹 5 個 advisory（1 low／2 moderate／2 high）；本輪未擴大升級範圍。
- 跟練／評分未新增，完整 Agent／MCP／自動修正未實作。
