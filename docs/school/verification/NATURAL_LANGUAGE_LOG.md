# 自然語言入口 Verification Log

2026-10-31（Asia/Taipei）；操作者：B 整合工作／Codex。這是本輪真實模型觀測，不以單元測試替身作證據。與 [既有兩個模型失敗案例](VERIFICATION_LOG.md) 分開，原件全保留。

解讀使用 `gemini / gemini-3.6-flash / interpretation-v1.0`；生成使用同模型及 `planner-v2.1-strict`，Contract v2、內層譜 v1。原始 request／模型回應／解析／B 結果分別保存在 `evaluation/records/<ID>/`。[機讀摘要](../../development/b-server/evidence/natural-language/acceptance-summary.json) 與 [HTTP 實測原回應](../../../evaluation/natural-language-live-results.json) 可追溯。

## 逐案例人工比對

| 案例／原文 | 原件與預期 | 實際及判定 |
|---|---|---|
| 完整需求：「幫我做四小節、80 BPM 的初學 Funk，練反拍 Hi-Hat，只用大鼓、小鼓和 Hi-Hat。」 | [解讀原文](../../../evaluation/records/1ae8b616d57a447b94daf68936147bf6/interpretation-raw.json)；預期 funk／beginner／80／offbeat_hihat／三鼓聲，無預設 | 五項一致，ready；IAB 顯示五項來自文字，未自動生成。人工確認後 [生成 request](../../../evaluation/records/a095a1692cca43969b16c5d245ce7282/request.json)、[生成原文](../../../evaluation/records/a095a1692cca43969b16c5d245ce7282/raw_20261031T082731Z_609102dc-fcfe-4360-8a63-99693f59bea6_planner-v2.1-strict_0ed65a0f27e84f11bd830be755cfc197.json)，D passed=true、HTTP 200；UI 四小節／80 BPM 與原要求一致 |
| 缺資訊：「做個節奏」 | [解讀原文](../../../evaluation/records/c66a3168e491479fb369961ee865cddb/interpretation-raw.json)；預期不自行發明條件，以五項當前預設待確認 | conditions 空、issues 空；B 五項列 defaultedFields，resolvedRequest 等於 defaults。本輪以 HTTP 明確確認後 [生成結果](../../../evaluation/records/c7cc606753be4bad800c5419d3078eb8/outcome.json) D 通過、HTTP 200 |
| 矛盾：「80 BPM 又要 120 BPM，其他條件用預設。」 | [解讀原文](../../../evaluation/records/cc0696d7f6af4d8aa86fc1c3ed14e021/interpretation-raw.json)；預期 conflict、不可選一個 BPM 偷生成 | needs_revision，指出不能同時指定 80 與 120；沒有 resolvedRequest，沒有後續生成 |
| 不支援：「幫我寫八小節的鋼琴旋律，加入 swing。」 | [解讀原文](../../../evaluation/records/294589bb95a149399c5ea91e8037374d/interpretation-raw.json)；預期 unsupported、不可改成四小節鼓譜 | 三項 unsupported：八小節、鋼琴／旋律、swing；沒有 resolvedRequest／後續生成 |

正常案例解讀約 4144 ms、生成約 17015 ms；缺項案例解讀約 8476 ms、生成約 19418 ms；矛盾／不支援解讀約 5449／5270 ms。皆為單次樣本，不能推論穩定延遲。四個指定驗收案例的狀態與人工預期相符；生成只在兩個 ready 案例經確認後執行，兩筆均通過 D。這不是對全部自然語言理解率或曲風品質的估計。

另有 `d3591ccd0bb1455789d307c4e268cbb1` 的同正常文字獨立解讀原件，ready、無預設，保留為額外解讀觀測，不重複算成另一個完整 E2E。

## UI／播放證據

IAB（本機 5181，後端 8011）可觀察文字理解、確認與真實譜面。正常案例已操作音訊啟用、播放、從頭重播、停止；播放中顯示「正在播放四小節練習」，停止後顯示「聲音已啟用」並重新啟用播放按鈕。[停止畫面](../../development/b-server/evidence/natural-language/real-generation-stopped.png) 同時顯示解讀來源及音訊控制。

未取得揚聲器錄音／聽感量測，不把瀏覽器狀態當成可聽品質證明。取消／晚到／改字／切頁／失焦與舊流程另外由自動測試覆蓋，不把它們冒稱每一項都已做真實模型瀏覽器操作。

## 判定邊界與失敗分類

本批沒有觀察到可確認的自然語言理解錯誤，也沒有偽造失敗。needs_revision 是正確辨識到有問題的需求，**不是模型失敗**。若未來模型漏掉「只用大鼓」、誤讀 BPM 或無視不支援要求，須保存原始文字／完整模型回應／版本並以人工預期另立理解失敗案例。

D 通過只代表生成候選符合最後確認條件；不證明模型完整理解原文或 Funk 風格品質。解讀與生成的 LLM_OUTPUT_INVALID 分階段記錄，網路／供應商／額度／逾時分開，不當幻覺。未執行的 Windows 實機、另一組員重現、實際聽感及更多自然語言矩陣保留待驗。

English: We separate intent extraction from music generation. Users review explicit and defaulted conditions before confirming. The deterministic verifier checks the confirmed request, not the correctness of language understanding. In this small real batch, conflicting and unsupported requests were held for revision; these are successful diagnoses, not model hallucinations.
