# 節奏生成的確定性驗證

[`validate_practice(request, candidate)`](service.py) 先檢查 Schema，再依曲速、鼓件、拍點、難度和練習重點等 [共用規則](../../contracts/RULES.md) 回傳 `ValidationResult`。函式接收未知候選並回報問題，由 FastAPI 決定是否能按規則修補及重驗。MCP 的 `validate_practice` 也包裝同一個函式。

跟打建議的 Verifier 是另一個模型角色，由 [Advice Host](../advice.py) 指派並透過 MCP 重新取得演奏資料。Host 另外檢查建議引用、範圍與速度。參見 [MCP 元件](../mcp/README.md)及[三案例重現](../../docs/school/verification/FINAL.md)。

`server.verifier.tests` 涵蓋人工有效／無效候選。歷史真實模型輸出的重驗與版本見 [Verification Log](../../docs/school/verification/VERIFICATION_LOG.md)。
