# B 子工作區：HTTP 與流程

[任務書](../../docs/development/b-server/README.md) · [共同分級](../../docs/team/SCOPE.md) · [API 唯一契約](../../contracts/API.md)

## 期中必做

選項/生成 API、請求與候選工具接線、錯誤/證據串接、關鍵路由測試。只建立一個 Python 服務；注入替身只能作明確測試，正式流程不假成功。成功條件保持既有 Contract，不因期限略過檢查。

## 期中加分

評分 API、更多錯誤/批次診斷工具。既有接口保留。

## 未來／期末

MCP transport、Agent 自主工具選擇、自動修正協調；本輪提出藍圖。

2026-10-31：`app.py` 提供 `create_app` 與兩個必做端點，`python -m server` 啟動唯一 HTTP 服務；[B 交接](../../docs/development/b-server/HANDOFF.md) 記錄操作、替身／HTTP 模擬與待真實模型驗收項目。
