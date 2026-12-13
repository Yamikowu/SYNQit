# SYNQit

SYNQit is a finger-drumming practice prototype with conversational exercise generation, rule validation, and browser playback. The final-project direction adds guided practice, performance feedback, and MCP-based Tutor / Verifier coordination.

現有程式支援對話生成四小節節奏、修改、規則檢查與播放。跟打評分、MIDI 檔案匯入、MCP 與多代理仍待實作。既有 Play 可接收 MIDI／鍵盤演奏，與 Practice 的跟練評分是不同功能。

## Start here / 開發入口

1. 依下方設定，用人工範例確認自己的電腦能啟動。
2. 閱讀 [本次分工與交付方式](docs/team/README.md)，確認角色與第一輪任務。
3. 修改程式前閱讀 [技術規則](docs/team/TECH_RULES.md) 與 [共用資料契約](contracts/README.md)。

## Repository map / 目錄用途

| 位置 | 用途 |
| --- | --- |
| `src/` | React / TypeScript 前端；`practice/` 為練習頁，`layout/`、`phase2/` 為既有編輯與演奏功能 |
| `server/` | Python 後端；`api/` 為 HTTP 入口，`planner/` 為 LLM 生成，`verifier/` 為規則檢查，`scoring/` 為評分骨架 |
| `contracts/` | 共用 Schema、型別、API 規格與範例 |
| `evaluation/` | 驗證腳本、測試資料與歷史執行證據 |
| `docs/` | 開發、團隊、學校交付與歷史文件 |
| `postman/` | 既有外部服務模擬資料 |
| `tmp/`、`output/` | 本機暫存與匯出，不預設提交 Git |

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

開啟終端顯示的網址，進入 Practice，載入人工範例、啟用聲音並播放。此模式不需後端或金鑰，畫面明示為人工範例。停止服務後再切換模式；PowerShell 使用真實 API 前執行 `Remove-Item Env:VITE_PRACTICE_MODE`。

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
```

自動測試、真實模型、實體 Pad、聲音延遲的驗收分別記錄。

## Architecture & final delivery / 架構與期末交付

現行流程為 UI → Python API → LLM 生成 → 確定性規則檢查 → 可播放的節奏。`server/verifier/` 目前是規則工具；MCP Client / Servers 與 Tutor / Verifier Agents 為後續實作。

期末需交付可執行程式、與海報一致的高解析架構圖、英文或雙語 README、至少三個 System 1 → System 2 驗證案例，以及可公開存取的 GitHub。要求與功能順序見 [團隊文件](docs/team/README.md)。

- [現有程式架構](docs/development/architecture.md)
- [MCP 設計背景](docs/school/mcp/BLUEPRINT.md)
- [歷史驗證紀錄](docs/school/verification/VERIFICATION_LOG.md)
- [2026-11-01 驗收快照](docs/development/STATUS.md)
- [文件總覽](docs/README.md)

## Team contributions / 組員貢獻

姓名與學號待團隊補齊。

| 姓名 / Name | 學號 / Student ID | 責任 / Responsibilities |
| --- | --- | --- |
| 待填 | 待填 | 規劃：需求、共用介面、驗收標準與文件 |
| 待填 | 待填 | 實作一：介面、演奏與前後端對接 |
| 待填 | 待填 | 實作二：後端、AI / MCP 與前後端對接 |
| 待填 | 待填 | 驗證：案例、完整流程測試與證據 |

## Local files & credentials / 本機檔案與金鑰

設定範本為 `.env.example`。實際 `.env`、金鑰、`.venv/` 與 `node_modules/` 留本機。模型金鑰放後端；`VITE_` 變數會進入前端，僅放公開設定。執行證據分享前依 [紀錄政策](evaluation/records/README.md) 審查。
