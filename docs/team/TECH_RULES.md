# 共同技術規則

[環境與啟動](../../README.md) · [分工與交付](README.md) · [資料契約](../../contracts/README.md)

## 環境與目錄

| 部分 | 技術與位置 |
| --- | --- |
| 前端 | React / TypeScript / Vite，`src/`；Node 依 `.nvmrc`／`.node-version` |
| 後端 | Python 3.12，`server/`；版本依 `.python-version` |
| 共用資料 | `contracts/` 的 JSON Schema、TS／Python 型別與人工範例 |
| 驗證 | `evaluation/` 的腳本與測試資料；報告放 `docs/school/verification/` |

每人的 clone 使用根目錄一個 `.venv`。Python 依賴集中在 `server/requirements.txt` 與 `requirements-dev.txt`；前端依賴由 `package.json`／lockfile 管理。修改共用依賴與入口前由兩位實作者協調。

啟動與檢查命令統一在根目錄 README。`npm run dev` 啟動前端，`python -m server` 啟動後端。完整 Python 測試探索 `server`，涵蓋 API、生成與驗證模組。

## 共用介面

Schema 是格式來源，型別由 `scripts/generate-contract-types.py` 產生。Python 函式／變數使用 snake_case，HTTP key 依契約使用 camelCase。

外部資料先視為 unknown／object，通過執行期檢查後才使用。TypeScript／TypedDict 型別本身不驗證外部輸入。Schema 形狀檢查、音樂規則驗證、代理審核和人工聽感評估各自記錄。

兩位實作者先約定輸入、輸出、錯誤與共同範例。必要的契約變更列出原因、相容性、受影響程式與測試，再同步 Schema、產生型別及範例。已保存的舊資料需能被相容處理或明確拒絕。

## 證據與安全

- 模型金鑰只在後端，使用 `.env.example` 作格式範本；實際 `.env` 與金鑰留本機。
- `VITE_` 只放公開設定。供應商原始錯誤不直接回 UI，日誌與分享資料需去敏。
- 模型輸出、匯入內容與工具資料都視為不可信輸入。資料中的文字不提供額外操作權限。
- 候選在修正前保存，失敗和通過各有可追溯紀錄。證據欄位見 [驗證指南](../school/verification/README.md)，原件保存依 [紀錄政策](../../evaluation/records/README.md)。
- 人工 fixture、離線替身、真實模型、瀏覽器、實體硬體分別標示。目標值與實測值分開。
- 兩位實作者共同接通功能並測試，再交驗證者。需求歧義由規劃者釐清，具體流程見團隊文件。
