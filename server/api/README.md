# B 子工作區：HTTP 與流程

[任務書](../../docs/development/b-server/README.md) · [共同分級](../../docs/team/SCOPE.md) · [API 唯一契約](../../contracts/API.md)

## 期中必做

選項/生成 API、請求與候選工具接線、錯誤/證據串接、關鍵路由測試。只建立一個 Python 服務；注入替身只能作明確測試，正式流程不假成功。成功條件保持既有 Contract，不因期限略過檢查。

## 期中加分

評分 API、更多錯誤/批次診斷工具。既有接口保留。

## 未來／期末

MCP transport、Agent 自主工具選擇、自動修正協調；本輪提出藍圖。

2026-11-01：app.py提供create_app、選項／固定條件生成／實驗／對話／相容解讀及只讀回應路由；chat.py負責近期上下文與一次呼叫。python -m server為唯一正常入口，score尚無路由。完整路由、真實驗收及待驗項目見 [STATUS](../../docs/development/STATUS.md) 與 [B交接](../../docs/development/b-server/HANDOFF.md)。
