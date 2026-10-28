# B：Server / 曲風與練習設定與流程整合

> **本輪交付依據：[角色詳細任務書](../docs/development/b-server/README.md)。前兩天開發、後三天整合；B 是負責人。以下為模組參考，驗收優先級以角色任務書為準。**


> 必讀：[共同技術規則](../docs/team/TECH_RULES.md)。A 使用 TypeScript；B/C/D 使用 Python 3.12。各組遵守共同契約，不自行切換語言或另建執行環境。


## 先讀與開始開發

[總覽](../docs/README.md) · [團隊分工](../docs/team/README.md)

[共用契約](../contracts/README.md) → [API 與交接](../contracts/API.md) → [評分規則](../contracts/RULES.md)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


目前只有協作骨架，沒有可啟動後端；npm run dev 仍只啟動 Vite。B/C/D 已統一 Python 3.12；B 負責唯一 HTTP 入口與共用依賴，C/D 提供 Python 模組。目前已有型別與介面骨架，但 HTTP/LLM/業務邏輯尚未實作，詳見 [共同技術規則](../docs/team/TECH_RULES.md)。

## 責任

- 維護 contracts 與後端入口，提供練習選項清單和生成 API。
- 讀取練習設定 → 呼叫 C 的 Planner → 呼叫 D 的驗證器 → 回傳有效結果或明確錯誤。
- 定義 timeout、請求大小限制、錯誤格式；確保金鑰只在後端且不進日誌。
- 整理選項設定、基本評分與 MCP 工具規劃，見各子目錄。
- 接受各組員模組，不代寫所有 Prompt、驗證器或前端功能。

## 子目錄與擁有者

- [api](api/README.md)：B，HTTP 路由與協調。
- [data](data/README.md)：B，曲風/程度/focus 選項與必要樂器設定。
- [scoring](scoring/README.md)：B，確定性評分。
- [planner](planner/README.md)：C，模型生成。
- [verifier](verifier/README.md)：D，譜檢查。

## 期中邊界與驗收

固定選項設定、單一模型、手動重試；先不做 MCP transport、帳號、雲端部署或多代理自動循環。根目錄套件及 Vite proxy 等設定交 A 統一修改。完成後補後端測試與啟動文件，證明真實 API 可被前端呼叫，模型失敗/無效輸出可安全回傳。一般 HTTP API 不等於 MCP Server。

## Python 環境與檢查（從專案根目錄執行）

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements-dev.txt
python -m unittest discover -s server/tests -t . -v
python -m mypy
```

Windows 啟用方式見共同技術規則。Python 依賴與 mypy.ini 由 B 管理，不需要新增 npm 後端套件。

## 已建立的 Python 骨架

- [共用型別與 Protocol](../contracts/models.py)：保持 HTTP camelCase 欄位。
- [Schema 形狀驗證](../contracts/validation.py)：使用 jsonschema，不能替代 D 的語意驗證。
- [Planner 介面](planner/service.py)：C 實作 async generate_practice。
- [Verifier 介面](verifier/service.py)：D 實作 validate_practice。
- [評分介面](scoring/service.py)：B 實作 score_performance，經 POST /api/score 給 UI 使用。
- [契約測試](tests/test_contracts.py)：共享 JSON 範例、邊界值與 Protocol 型別相容性。

三個業務函式目前明確拋出 NotImplementedError；沒有 LLM、HTTP 路由或完整評分流程。B 仍須實作唯一 Python HTTP 服務並更新啟動文件，不能把骨架測試通過寫成 Demo 已完成。
