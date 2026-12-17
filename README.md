# SYNQit

SYNQit is a finger-drumming practice prototype with conversational exercise generation, rule validation, browser playback, and a performance-scoring backend with MCP-based Tutor / Verifier coordination.

Practice 支援對話生成四小節節奏、MIDI 匯入、鍵盤／Pad 跟打、評分與歷程。FastAPI 透過 stdio MCP 為 Tutor 與 Verifier 取得演奏證據，並將已查證的回饋與建議保存至 SQLite。

## Audience and measures / 使用者與成效指標

SYNQit is for beginner and intermediate pad drummers who need a manageable groove, feedback on individual hits, and a specific exercise to try next. A keyboard works for the software demo. Practice uses the configured bindings or the default F (kick), J (snare), and K (hi-hat) keys.

| Measure / 指標 | How to measure / 量測方式 |
| --- | --- |
| Time to first practice / 到首次跟打的時間 | Measure from opening Practice to the first recorded beat. Report median and number of completed sessions. |
| Hit rate / 命中率 | Matched hits divided by target events. Compare successive takes of the same pattern and tempo. |
| Unsupported outputs caught / 攔截缺少證據的輸出 | Cases blocked or corrected divided by known-invalid cases in the replay suite. Report live observations and controlled cases separately. |

Current measurements and evidence are in the [final verification record](docs/school/verification/FINAL.md).

## Start here / 開發入口

1. 依下方設定，用人工範例確認自己的電腦能啟動。
2. 從 [目前架構](docs/development/architecture.md) 查看生成、評分與 MCP 查證的實際路徑。
3. 修改程式前閱讀 [技術規則](docs/team/TECH_RULES.md) 與 [共用資料契約](contracts/README.md)。

## Repository map / 目錄用途

| 位置                  | 用途                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`              | React / TypeScript 前端；`practice/` 為練習頁，`layout/`、`phase2/` 為既有編輯與演奏功能                                                             |
| `server/`           | Python 後端；`api/` 為 HTTP 入口，`planner/` 為 LLM 生成，`verifier/` 為規則檢查，`scoring/` 為確定性評分，`mcp/` 為唯讀工具／資源／角色 prompts |
| `contracts/`        | 共用 Schema、型別、API 規格與範例                                                                                                                          |
| `evaluation/`       | 驗證腳本、測試資料與歷史執行證據                                                                                                                           |
| `docs/`             | 開發、團隊、學校交付與歷史文件                                                                                                                             |
| `postman/`          | 既有外部服務模擬資料                                                                                                                                       |
| `tmp/`、`output/` | 本機暫存與匯出，不預設提交 Git                                                                                                                             |

## Setup & execution / 環境與啟動

命令均從專案根目錄執行。使用 Node.js 24.22.1（`.nvmrc`）與 Python 3.12（`.python-version`）。

### Frontend dependencies

```sh
nvm install
nvm use
npm ci
```

### First run without an API key

macOS / Linux：

```sh
VITE_PRACTICE_MODE=fixture npm run dev
```

Windows PowerShell：

```powershell
$env:VITE_PRACTICE_MODE = "fixture"
npm run dev
```

開啟終端顯示的網址，進入 Practice，依序按「載入人工範例」、「啟用聲音」、「聽示範」。按「開始跟打」後使用畫面列出的鍵位。已有綁定頁鍵位時會直接沿用。人工範例模式可離線使用。停止服務後再切換模式。PowerShell 使用真實 API 前執行 `Remove-Item Env:VITE_PRACTICE_MODE`。

### Python dependencies

macOS / Linux：

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements-dev.txt
```

Windows PowerShell：

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r server/requirements-dev.txt
```

### Run with the real model

首次使用時複製 `.env.example` 為 `.env`；已有設定時保留原檔。在本機填入後端金鑰。範例供應商為 OpenRouter，模型為 `google/gemini-2.5-flash-lite`，真實呼叫會使用帳號額度。

終端一，啟用 `.venv` 後：

```sh
python -m server
```

終端二：

```sh
npm run dev
```

後端使用 `http://127.0.0.1:8000`，前端以 Vite 顯示的網址為準。`.env.example` 的開發 proxy 將 `/api` 導向後端。修改設定後重啟對應服務。[詳細操作](docs/development/usage.md)。

### Practice backend / 評分、建議與歷程

`python -m server` 啟動時建立 `evaluation/records/practice.sqlite3`；設定 `SYNQIT_RAW_RECORD_DIR` 時，資料庫與證據一同放在該目錄。評分與歷程不需要模型金鑰。以現有人工範例呼叫：

```sh
curl -sS http://127.0.0.1:8000/api/score \
  -H 'Content-Type: application/json' \
  -H 'X-SYNQit-Attempt-Id: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' \
  --data-binary @contracts/examples/score-request.json
curl -sS http://127.0.0.1:8000/api/practice-attempts
```

重送相同跟打沿用同一 header 與 body；新的跟打必須換新的小寫 32 位 hex UUID。成功的 `requestId` 是後續使用的 `attemptId`。以該值請求建議：

```sh
curl -sS http://127.0.0.1:8000/api/practice-advice \
  -H 'Content-Type: application/json' \
  -d '{"version":2,"attemptId":"填入評分回傳的32位ID"}'
```

建議會呼叫已設定的模型，使用帳號額度。Host 固定編排 Tutor → Verifier，透過官方 MCP SDK 自動啟動 `python -m server.mcp --database <資料庫絕對路徑>`；每個處理 Task 管理自己的 stdio 子程序，結束時關閉，無須另開 MCP 終端。角色各自取得同一嘗試的證據，Host 再核對引用與 BPM；最多修正一次才回已查證建議。`SYNQIT_ADVICE_TIMEOUT` 預設總期限 180 秒，MCP 單次操作 10 秒。

同一 Host／單 worker 下，同一嘗試的並行建議共用處理；跨 worker／跨 Host 的模型呼叫合併不在此版本範圍。成功建議會保存，重啟後可讀。每個角色用一次唯讀 MCP 呼叫取得統計與逐拍資料。完整工具與獨立啟動方式見 [MCP README](server/mcp/README.md)，可重現的效能量測與模型比較方式見 [評估](evaluation/README.md)。

## Development checks / 開發檢查

```sh
npm run contracts:check
npm test
npm run build
```

啟用 `.venv` 後：

```sh
python scripts/generate-contract-types.py --check
python -m unittest discover -s server -t .
python -m mypy
python -m evaluation.verify_practice
```

自動測試、真實模型、實體 Pad、聲音延遲的驗收分別記錄。

`evaluation.verify_practice` 不呼叫外部模型：它用真實 stdio MCP 重驗 V1-01／V1-02 歷史原件，並以明示注入的 Tutor／Verifier 重現 V1-03 的錯誤引用、修正成功及持續失敗。完整證據留在新的 `evaluation/records/system2-<ID>/`，不覆寫歷史原件；此結果不能宣稱已觀測到新的真實模型失敗。

## Architecture & final delivery / 架構與期末交付

生成流程為 UI → Python API → LLM 生成 → 確定性規則檢查 → 可播放的節奏。若唯一問題是缺少練習重點拍點，Host 補拍後重驗並保留前後紀錄。評分經 FastAPI 寫入 SQLite。建議由 Tutor 與 Verifier 分別透過 stdio MCP 取得證據，Host 核對並保存已核准建議。評分備援在介面獨立標示。

期末需交付可執行程式、與海報一致的高解析架構圖、英文或雙語 README、至少三個 System 1 → System 2 驗證案例，以及可公開存取的 GitHub。要求與功能順序見 [團隊文件](docs/team/README.md)。

- [現有程式架構](docs/development/architecture.md)
- [期末架構圖與海報](docs/school/README.md)
- [MCP 歷史藍圖](docs/school/mcp/BLUEPRINT.md)
- [歷史驗證紀錄](docs/school/verification/VERIFICATION_LOG.md)
- [實作與驗收狀態](docs/development/STATUS.md)
- [文件總覽](docs/README.md)

## Team contributions / 組員貢獻

| 姓名 / Name | 學號 / Student ID |
| --- | --- |
| 陳如恩 | 412401082 |
| 黃旭 | 412401094 |
| 楊沛蓁 | 412401123 |
| 鄔雨彤 | 412401135 |

Team work covers requirements and shared contracts, practice UI and playback, scoring and MCP orchestration, and end-to-end verification. See the [team responsibilities](docs/team/README.md) for the deliverables of each role. 個人與角色的對應待團隊確認。

## Local files & credentials / 本機檔案與金鑰

設定範本為 `.env.example`。實際 `.env`、金鑰、`.venv/` 與 `node_modules/` 留本機。模型金鑰放後端；`VITE_` 變數會進入前端，僅放公開設定。執行證據分享前依 [紀錄政策](evaluation/records/README.md) 審查。
