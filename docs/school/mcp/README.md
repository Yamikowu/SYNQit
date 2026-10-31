# MCP / 多代理改造藍圖

[共同分級與簡報依據](../../team/SCOPE.md) · [API](../../../contracts/API.md) · [規則](../../../contracts/RULES.md) · [真實失敗分析](../verification/README.md)

## 期中必做：交設計，不要求執行整套系統

B 協調工具與服務圖，C 提供未來 Planner Agent 設計，D 提供 Verifier Agent/證據設計。建議 B 寫 tools-and-server.md、C 寫 planner-agent.md、D 寫 verifier-agent.md；這些檔案目前若尚未建立，不當作已交付。

藍圖必須能回答：目前 System 1 哪裡出錯？將由哪個工具取得哪些證據？哪個角色使用？如何回傳/修正/停止？與已存在的一般 HTTP API/確定性函式有何差別？

候選工具沿用 get_practice_options、analyze_pattern、validate_practice、score_performance 的設計方向，依真實失敗選必要工具。標每項已實作/骨架/設計，沒有工具不得宣稱已呼叫成功。圖包含 Host/Client/Server、工具資料來源、角色交接及失敗/終止路徑，不必新增 Contract 格式。

## 期中加分

必做與證據完成後，可以補更詳細工具規格、診斷呈現或離線驗證示意；不是完整 MCP 或代理執行的前置要求。

## 未來／期末：實作設計

完整 MCP Client/Server/transport、自主工具選擇、Planner/Verifier Agents、自動修正與重試上限/人工介入。保留目前規劃，不要求期中把全部工具或多代理跑起來。

基本 Schema/確定性檢查不是 Verifier Agent；單次 Prompt/LLM 呼叫不是完整 Planner Agent。曲風品質與硬規則分開，不能聲稱 MCP 本身消除幻覺。目前本目錄為設計工作規格，不是已完成 MCP。

## 本輪交付

2026-10-31：[MCP／多代理藍圖](BLUEPRINT.md) 已整理工具、角色、證據、修正與終止／授權邊界；全部為設計，未新增 MCP 或代理執行。
