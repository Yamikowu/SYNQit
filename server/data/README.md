# 曲風與練習選項

[`get_practice_options()`](options.py) 從共用選項範例載入受控設定，驗證 Schema、ID 唯一性、enum 完整性及 focus 所需鼓件。FastAPI 透過 `GET /api/practice-options` 提供結果；固定選項可作為對話缺項時的預設，也可用於固定條件生成。

[API](../../contracts/API.md) · [選項 JSON 範例](../../contracts/examples/options-response.json) · [共用鼓譜規則](../../contracts/RULES.md)
