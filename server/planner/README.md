# LLM 生成與共用供應商

[設定與費用限制](../../docs/development/providers.md) · [模型選型與評估](../../evaluation/README.md) · [Contract](../../contracts/README.md)

- [`service.py`](service.py) 提供共用供應商 transport、模型設定、解析和原始紀錄。報告裡的 provider、model、promptVersion 由程式填寫。
- 固定條件生成使用 `generate_practice(request)`，預設 `planner-v2.1-strict`，另有供歷史比較的 `planner-v2.0-baseline`。可解析的候選交給 Host 和確定性驗證器。
- [對話路由](../api/chat.py) 使用共用 transport，一次請求回傳文字與可選節奏。歷史 `interpretation-v1.0` 兩階段相容入口在 [`interpretation.py`](interpretation.py)。
- [建議 Host](../advice.py) 經相同 transport 呼叫 Tutor 和 Verifier。角色 prompts 由 MCP Server 提供，工具由 Host 呼叫。
- `LLM_UNAVAILABLE` 代表供應商不可用，`LLM_TIMEOUT` 代表逾時，`LLM_OUTPUT_INVALID` 代表回應缺失、截斷或無法依預期格式解讀。

在已啟用的 Python 環境執行 `python -m unittest discover -s server/planner -t .` 可離線檢查 prompt、解析、供應商錯誤映射及原始紀錄。要重現真實模型操作，見 [專案啟動](../../README.md#run-with-the-real-model)。
