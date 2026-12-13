# HTTP 與流程

[啟動](../../README.md) · [API 契約](../../contracts/API.md)

`app.py` 的 `create_app` 是唯一 HTTP app factory。原有選項、固定條件生成、實驗、對話、相容解讀與回應查閱路由保持原語意。

`practice.py` 新增 `/api/score`、`/api/practice-advice`、`/api/practice-attempts`。評分先驗請求及譜面基本規則，再呼叫共用確定性函式，以 SQLite 交易保存後才回成功。建議的模型與工具故障沿用安全 ApiFailure，422 帶非空 ValidationResult。

`create_app(records_dir=..., advice_transport=..., advice_timeout=..., mcp_timeout=...)` 提供明確測試注入。新路由依賴 lifespan 初始化資料庫；ASGI 測試須包在 `app.router.lifespan_context(app)` 內。正式啟動交由 uvicorn 執行 lifespan，不使用人工成功 fallback。

同一 Host／單 worker 內，建議按 attemptId 共用處理 Task；連線取消不終止其他等待者。完成後的 Advice 保存於 SQLite，模型原文及工具診斷位於 `<records_dir>/<attemptId>/advice/<run requestId>/`。
