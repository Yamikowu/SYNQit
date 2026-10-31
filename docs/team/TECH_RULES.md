# 共同技術與環境（唯一維護位置）

> 整合現況（2026-10-31）：`npm run dev` 仍只啟動 Vite；另一終端可用 `python -m server` 啟動新增 B 服務。依賴、`.env`、proxy 與驗收限制見 [B 交接](../development/b-server/HANDOFF.md)。下方「沒有服務」是整合前基線。

[範圍分級](SCOPE.md) · [團隊分工](README.md) · [Contract](../../contracts/README.md)

分級依 SCOPE，不因這裡保留函式/測試命令就要求實作全部未來功能。老師 UI 指引差異也見 SCOPE，本次保留既有 React 與 Python 決策。

## 技術與邊界

| 分工 | 技術 / 責任 |
| --- | --- |
| A | React + TypeScript + Vite；音效在瀏覽器排程；Node 版本見 .nvmrc/.node-version |
| B | Python 3.12；唯一 HTTP 入口、設定、基本工具、流程；評分為加分 |
| C | Python 3.12；async generate_practice(request)，期中為一般 LLM 模組，不要求 Planner Agent |
| D | Python 3.12；測試/診斷/Log，validate_practice(request,candidate) 是確定性工具，不是 Verifier Agent |
| 共用 | JSON Schema + JSON 範例；A 用 contracts/index.ts，B/C/D 用 contracts/models.py |

Python 函式/變數 snake_case，HTTP key 保持 Contract 的 camelCase。TypedDict/TS 型別不驗證 runtime，外部輸入先視為 object/unknown，再驗證。規則數值與 API 只連結 contracts，不複製新定義。

C/D 不另開 HTTP 服務；每人自己的 clone 建根目錄一個 .venv，不在子模組另維護依賴。B 管 server/requirements.txt、requirements-dev.txt、mypy.ini 與入口。A 管 npm/lock、Vite 和前端設定；跨組需求交負責人。HTTP 框架/模型 SDK 由 B/C 一次選定並記錄，不重建整個專案。

## Python 環境與現有檢查

從專案根目錄：

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements-dev.txt
python scripts/generate-contract-types.py --check
python -m unittest discover -s server/tests -t . -v
python -m mypy
```

Windows 建立用 py -3.12 -m venv .venv，啟用用 .venv\Scripts\activate，後續 python 命令相同。不用系統 Python 3.9 執行後端。

## 前端與共用檢查

```sh
nvm install
nvm use
npm ci
npm run dev
npm run contracts:check
npm test
npm run build
```

npm run dev 現在只啟動 Vite；目前沒有可啟動 HTTP/LLM 業務服務。以上共享測試證明型別/契約等基線，不代表真實模型或端到端流程完成。各模組實作後補對應測試與真實啟動命令；未建立的 CLI 不當現有命令。

## 資料、安全與變更

Contract v2 請求/envelope 與未變更的內層譜/評分版本、函式簽名依 contracts。不得手動把所有 version 改成同一數字。Schema 是資料來源，型別由 scripts/generate-contract-types.py 產生；本次不改格式、數值或生成檔。

未知候選先做基本 Schema 檢查；contracts/validation.py 不等於全部語意規則，scripts/check-contracts.mjs 也不是正式 Verifier。要宣告通過既有 validation，必須遵守契約原定條件；不能藉縮期中範圍假報通過。

金鑰只在後端環境，不放 VITE_、前端、Git 或日誌；.env/.venv 不提交。錯誤依 API 契約去敏，不回 stack trace。模型原始回覆去敏後保存，不以人工資料假冒。

保持既有功能、骨架與未來設計；不因分級刪除程式或改 Contract。遇到必要變更先列理由、受影響組員/檔案/相容性，交 B 協調。scope/技術/契約各只有一處規則，其他文件只引用。

## 整合權責

組員獨立完成並交付模組，不承擔整套系統接線。B 接手整合後可修改跨模組入口、proxy 與整合配置，具體邊界只在 [團隊分工](README.md) 維護；原作者配合修正自己的模組問題。


自然語言擴充的新增端點／型別／來源 header 已依產品計畫核定，理由及相容性見 [API 擴充](../../contracts/API.md#自然語言解讀擴充v22026-10-31)。原 26 個 Schema 定義及 RULES 硬規則不變，型別仍由同一產生器產生，不手改。
