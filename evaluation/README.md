# 驗證、效能與模型選型

[期末案例](../docs/school/verification/FINAL.md) · [人工資料](fixtures/README.md) · [紀錄政策](records/README.md) · [歷史整合測試](TEST_PLAN.md)

## 免金鑰重驗

- `python -m evaluation.verify_practice` 在隔離的 SQLite 及真實 stdio MCP 重跑三個期末案例。舊模型候選與注入的 Tutor／Verifier 回覆各自標示。
- `python -m evaluation.verify_records` 檢查已保存的固定條件生成候選。`python -m evaluation.verify_record <requestId>` 重新驗證單筆候選。
- 瀏覽器、真實模型、硬體輸入與音訊需各自提供證據。公開報告保留可核對的摘要，原件依紀錄政策處理。

## MCP 查詢效能

`python -m evaluation.benchmark_mcp` 以共用人工評分範例，在同一個已啟動的 stdio session 交錯比較兩個獨立工具和一個合併工具。兩種回應都會核對內容一致。此測試無需憑證，也不呼叫任何模型。

每輪完整 Tutor／Verifier 建議中的取證從四次 MCP 工具呼叫降至兩次。每個角色各有一次獨立的 SQLite 取證，Verifier 仍在提案後重新讀取。新產生的紀錄分別保存 MCP 啟動時間、prompt 與工具往返時間、模型呼叫等待時間，以及整次建議的 `elapsedMs`。欄位及檔名見 [MCP 文件](../server/mcp/README.md)。

本機微基準固定同一筆評分，交錯各量 60 次。每個角色的查詢中位數從 **10.50 ms** 降到 **5.72 ms**，P95 從 **11.10 ms** 降到 **5.88 ms**。這組數字只涵蓋已建立 MCP session 的查詢往返。整體使用者等待時間另包含程序啟動、模型回覆、驗證與保存。

## 模型選型

現有模型有成功及失敗紀錄。早期生成曾用非整數力度、把拍點起算方式用錯；同一個歷史模型版本採用較明確的 prompt 後，保存的候選由 baseline 的 0/6 通過變為 strict 的 7/7 通過，strict 另有一筆供應商錯誤。這是小樣本歷史觀測。跟打建議另觀察到本機 Verifier 混淆事件索引與拍點，以及混淆代表性引用筆數和晚拍總數。[歷史生成驗證](../docs/school/verification/VERIFICATION_LOG.md) · [逐拍查證紀錄](../docs/school/verification/TIMING_ADVICE.md)

最近一筆實測 G4 請求改練 snare，但畫面保留了原本 kick／hi-hat 的證據索引。Host 仍檢查這些舊鼓件，候選最後只改了 kick 與 hi-hat 就通過。這個衝突也要納入測試，確認最新文字和繼承的練習目標如何處理。[去敏案例與判讀方式](../docs/team/驗證/期末交接.md#任務一產出期末驗證報告)

建議用 `google/gemini-2.5-flash-lite` 作現有基準，將 `google/gemini-3.5-flash-lite` 列為第一個對照候選。候選支援結構化輸出，但費率超過目前 OpenRouter 允許的上限。這是評估候選，正式設定仍使用現有模型。[供應商設定](../docs/development/providers.md) · [OpenRouter 模型資料](https://openrouter.ai/google/gemini-3.5-flash-lite)

| 評估項目 | 固定輸入與計分 |
| --- | --- |
| 生成 | 同一批用途、BPM、難度、鼓件限制和多輪修改。記錄原始候選首次通過率、缺拍／多鼓件等錯誤、修補率、修補後通過率。以去識別的同速音訊比較曲風及練習難度。 |
| Tutor | 固定同一份逐拍證據與 prompt。涵蓋準時、整小節漏打、早晚混合及合理降速，記錄引用正確率、建議是否針對問題、首輪可用比例。 |
| Verifier | 對兩個候選模型給相同提案和證據，測合理提案是否通過，以及錯數字、錯索引、錯練習範圍是否被拒絕。 |
| 延遲與費用 | 每組保留模型、prompt 版本、分母、每次耗時和可用量，另記逾時、截斷、限流。使用相同案例與設定重試，避免把修補後成品當成原始模型品質。 |

候選模型要能輸出可編輯、可驗證的鼓點 JSON，並準確解讀結構化評分。音樂生成能力則以同一批譜的實際聽感來判定。


## 鼓譜與教練基準

`uv run --no-project --python .venv/bin/python -m evaluation.groove_baseline` 以目前供應商透過兩個正式 HTTP 入口各跑九組曲風與難度，會使用模型額度。每次建立獨立目錄。results.json 記錄原稿、修補與成品結果，listen.html 提供匿名 A/B 音檔，使用相同的三件取樣、90 BPM 和固定混音增益。解盲前分別評曲風、樂句連貫性與可演奏性。

2026-12-17 使用 Gemini 2.5 Flash Lite 的第一批 18 次呼叫，固定條件原稿 8/9、對話原稿 5/9 符合題目硬規則，既有修補後共 15/18。修正排序後重播 17 份可解析原稿，另用結構化輸出重生進階 Funk 一次，取得 18 份可播放譜。這是重播加一次重試的結果。音樂性待盲聽評分。

同日重播既有 90 BPM 跟打，實際 Tutor 與 Verifier 第一輪核准第 3、4 小節未配對的觀察，產出從 beat 8 起、長 8 拍的原速循環。獨立瀏覽器回放核對顯示文字、套用譜、引用 17 與 25，以及保存的歷程。這筆案例尚未量測練習後的學習效果。
