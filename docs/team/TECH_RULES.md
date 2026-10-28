# 共同技術規則（A / B / C / D 必讀）

[團隊分工](README.md) · [文件導覽](../README.md) · [Contract v2](../../contracts/README.md)

語言已定案：A 前端維持 TypeScript；B/C/D 後端全部改用 Python。所有協助開發的 AI 必須遵守本頁，不再自行選語言。資料格式與驗證/評分數值以 contracts 為準。

## 技術與責任

| 項目 | 決定 |
| --- | --- |
| A / UI | TypeScript、React + Vite，沿用既有介面與瀏覽器 Web Audio/MIDI |
| B / Server | Python 3.12，唯一 HTTP 入口、曲風與練習設定與評分 |
| C / Planner | Python 3.12 模組，由 B await 呼叫 generate_practice |
| D / Verifier | Python 3.12 純驗證函式 validate_practice；評估腳本同樣 Python |
| 評分 | Python 純函式 score_performance，由 B 的 API 執行，A 在練習結束後傳紀錄 |
| Python 依賴 | 共用根目錄 .venv，server/requirements.txt、requirements-dev.txt 由 B 管理 |
| Python 型別與測試 | TypedDict / Protocol、strict mypy、unittest；JSON Schema draft 2020-12 驗證輸入 |
| 前端環境 | Node.js 版本見 .nvmrc；npm、根目錄 package.json / package-lock.json、TypeScript strict |
| 共用契約 | JSON Schema + JSON 範例；A 用 contracts/index.ts，B/C/D 用 contracts/models.py |

HTTP JSON 欄位保留 camelCase（如 targetBpm、instrumentId），Python 函式/區域變數用 snake_case。不可把 HTTP 欄位自行改成 snake_case。Python TypedDict 不會自動驗證輸入；未知資料用 object，先 Schema 驗證再轉成具體型別。

## 模組邊界

- A 負責 src/practice/ 與前端入口。即時播放與輸入時間在瀏覽器處理，不等待網路或 LLM；不得匯入 Python 模組或模型 SDK。
- B 管理 server/api/、data/、scoring/ 與唯一後端入口。C/D 不各自建立 HTTP Server 或模組專用環境/依賴檔。每人在自己的 clone 建立一個根目錄 .venv 即可。
- C 在 server/planner/service.py 實作 async generate_practice；金鑰與 SDK 留在後端。
- D 在 server/verifier/service.py 實作 validate_practice，不呼叫 LLM、不修改候選輸入。
- 評分評人的演奏，Verifier 檢查 AI 譜；不要混成同一判定。A 不再複製 Python 評分演算法到 TS。
- 每組維護自己的模組測試與串接，不把整合全部交給 A/B。

## 環境與現有命令

在專案根目錄建立環境（.python-version 指定 3.12）：

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements-dev.txt
python -m unittest discover -s server/tests -t . -v
python -m mypy
```

Windows 可用 `py -3.12 -m venv .venv` 和 `.venv\Scripts\activate`；後續命令相同。所有 Python 命令從根目錄執行，確保 import contracts / server 正確。不要以系統 Python 3.9 執行此後端。

A 管理 package.json、package-lock.json、vite.config.ts、tsconfig.json；B 管理 Python requirements、mypy.ini、server 啟動入口。新增 Python 依賴不寫進 npm、不再建立 Node 後端；前端 npm 依賴仍由 A 統一維護。

後端目前是可匯入的介面骨架，generate_practice、validate_practice、score_performance 明確拋 NotImplementedError，不是假造成功回應。HTTP 服務、LLM、語意驗證與評分尚未完成；B 補入口後須記錄真實啟動方式。npm run dev 目前只啟動前端。

HTTP 框架與模型 SDK 由 B 協調 C/D 後選定一次，加入共用 Python 依賴並更新 server/README.md；不各自引入多套服務。當前 jsonschema 提供正式 Schema 形狀檢查，並不取代 D 的音樂/難度規則。

## 安全、接口與驗收

- contracts/schema.json 為 wire format 依據；同步維護 models.py、index.ts、API 文件、JSON 範例與測試。不相容變更先四組確認。
- UI 與 Python 經 HTTP/JSON 溝通。三個 Python Protocol 見 models.py；TypeScript 不再提供後端函式簽名。
- API 錯誤遵守 contracts/API.md，不回傳 stack trace、供應商秘密或金鑰。
- 金鑰只從後端環境讀取，不放 VITE_ 變數、前端或 Git；.env 與 .venv 已忽略。
- npm run contracts:check / npm test / npm run build 檢查前端與 JS 參考案例；Python 必須另跑 unittest 與 mypy。前端建置成功不代表後端已驗證。
- Python 測試目前證明契約範例與介面一致，不代表真實 LLM 或業務流程完成。

期中仍用固定曲風練習與手動重試，完整 MCP、多代理自動修正留作後續設計。沿用 React 是目前產品決策；老師第 6 頁另建議 Gradio/Streamlit，僅改後端為 Python 不代表前端已完全遵循該指引。

## 本輪時程與指令優先序

依 [五天計畫](README.md) 執行：B 為負責人，前兩天獨立模組、後三天共同整合。先讀角色任務書，再由 AI 實作與測試；P0 必交、P1 評分/硬體不阻擋展示。詳細交接與整合見 [交接模板](HANDOFF_TEMPLATE.md)、[整合清單](INTEGRATION.md)。

## 曲風生成 v2 交接

本輪已移除歌曲來源/匯入依賴，C 接 generate_practice(request)，D 接 validate_practice(request, candidate)。請求與 HTTP envelope version=2；未變更的內層 PracticePattern/ScoreResult 仍 version=1。不要沿用舊分支中的 source 參數。型別由 scripts/generate-contract-types.py 從 Schema 產生，先改 Schema 再產生，不手動維護兩套欄位。
