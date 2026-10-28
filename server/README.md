# B：Server / 歌曲資料與流程整合

## 先讀與開始開發

[總覽](../docs/README.md) · [團隊分工](../docs/team/README.md)

[共用契約](../contracts/README.md) → [API 與交接](../contracts/API.md) → [評分規則](../contracts/RULES.md)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


目前只有協作骨架，沒有可啟動後端；npm run dev 仍只啟動 Vite。B/C/D 先確認後端語言、啟動與測試方式，B 再補可執行入口與命令。

## 責任

- 維護 contracts 與後端入口，提供歌曲清單和生成 API。
- 讀取來源片段 → 呼叫 C 的 Planner → 呼叫 D 的驗證器 → 回傳有效結果或明確錯誤。
- 定義 timeout、請求大小限制、錯誤格式；確保金鑰只在後端且不進日誌。
- 整理歌曲資料、基本評分與 MCP 工具規劃，見各子目錄。
- 接受各組員模組，不代寫所有 Prompt、驗證器或前端功能。

## 子目錄與擁有者

- [api](api/README.md)：B，HTTP 路由與協調。
- [data](data/README.md)：B，來源歌曲片段。
- [scoring](scoring/README.md)：B，確定性評分。
- [planner](planner/README.md)：C，模型生成。
- [verifier](verifier/README.md)：D，譜檢查。

## 期中邊界與驗收

固定來源資料、單一模型、手動重試；先不做 MCP transport、帳號、雲端部署或多代理自動循環。根目錄套件及 Vite proxy 等設定交 A 統一修改。完成後補後端測試與啟動文件，證明真實 API 可被前端呼叫，模型失敗/無效輸出可安全回傳。一般 HTTP API 不等於 MCP Server。
