# 自然語言需求入口：實作與驗收

> 歷史版本：本文只描述2026-10-31舊interpretation-v1.0「理解→確認→生成」。現行文字UI已改直接生成與多輪上下文，使用 [CONVERSATION](CONVERSATION.md)，勿依本文操作新UI。


2026-10-31（Asia/Taipei），B 整合工作／Codex。自然語言是本組產品選擇，不是老師明定要求。本輪未新增聊天、Agent、自主工具選擇、自動修正、MCP transport、跟練或評分。

## 使用方式

沿用 [B 啟動方式](HANDOFF.md#啟動)：後端 `python -m server`，前端 `npm run dev`。HTTP 模式預設為「文字需求」，有正常後端 key 才能真實理解／生成；不在前端或聊天中填金鑰。

1. 輸入需求，必要時先調下方「缺項預設條件」。文字明確要求優先，未指定的條件才用當時表單快照。
2. 按「理解需求」。C 真實模型只抽取明確條件／問題，B 驗格式並補缺項，不生成鼓譜。
3. 看「請確認系統理解」的五個條件，逐項標示來自文字／使用預設；可在表單修正，修改項目顯示「已手動修改」。
4. 按「確認條件並生成」，才呼叫原生成 API → C strict → D。只有成功才可啟用音訊並播放。
5. 需求矛盾、不支援或歧義則顯示問題、修改文字或預設後重送。未改正前沒有可生成的理解結果。

支援範圍仍為四小節、4/4、40–200 BPM、直拍量化、三種鼓聲及既有風格／難度／單一重點。八小節、鋼琴旋律、完整歌曲、swing 不會被默默改成支援條件。**辨識是否漏掉要求仍依賴模型及使用者確認**；B Schema 與 D 都無法證明自然語言完全理解正確。

「直接選條件」保留舊生成流程；fixture 模式保留固定人工範例，不提供假解讀。新前端連舊後端 404／405 時明確提示不支援，不自動假成功。

## 相容性與責任

新增 POST `/api/interpret-practice`，採用 [API 擴充契約](../../../contracts/API.md#自然語言解讀擴充v22026-10-31)。新增 7 個 Schema 定義與 6 個人工範例；**原 26 個定義逐一比對未變**，原三個 Protocol、內層譜、D 工具、播放器均保留。

模型抽取的 `conditions` 是部分既有欄位，`issues` 為 ambiguous／conflict／unsupported。非法模型輸出回 422，不轉型、修補或當缺項。有效問題回 200 needs_revision，與供應商錯誤／逾時分開。B 只補缺項並驗 focus／樂器相容性；D 只驗最後確認的明確條件與生成候選。

生成 request／成功 envelope 不增欄位；確認時建立新 clientRequestId，以可選 `X-SYNQit-Interpretation-Id` 關聯 ready 解讀。ID 只作來源索引，不是認證或聊天 session。不存在、路徑式或非 ready ID 回 400且不呼叫生成。手動修改後仍保存解讀條件與 confirmedRequest／changedFields。

## 取消、重試與保存

解讀和生成共用工作鎖、AbortController、epoch、active／adapter 檢查。取消／改字／切換模式／切頁後，晚到成功與錯誤都不能改新狀態。開始作業停止播放；原切頁／失焦播放器清理保留。生成失敗手動重試同一組確認條件，不再付費解讀；修改文字則失效舊理解，需重解讀。舊譜保留時標「上次生成結果」。

每次解讀都保存到 `evaluation/records/<requestId>/`：

- `interpretation-request.json`：收到的原始文字、trim 後請求、defaults、時間、版本。
- `interpretation-raw.json`：模型原文、解析或錯誤、provider／model／promptVersion。
- `interpretation-extraction.json`：C 抽取結果，保留於合併前。
- `interpretation-response.json`：B 合併與問題結果，僅成功完成保存才可回應並作來源。
- outcome／error／late 檔案：階段耗時、錯誤與未交付狀態。逾時晚到不建立 ready 來源。

沿用 UTF-8、去敏、唯一目錄／排他建立。兩階段各自採既有 B deadline（預設 130 秒），每次供應商呼叫採現有 timeout；沒有自動重解讀／修正。取消不能保證供應商呼叫硬停止或免計費。

## 已實跑結果

| 檢查 | 結果 |
|---|---|
| 前端測試 | 72 項通過（舊 58 項保留，選項元件測試明確選「直接選條件」；新增 14 項） |
| Python 全 server 測試 | 67 項通過（舊 53 項＋解讀 14 項） |
| contracts:check | 33 definitions／22 fixtures 通過；舊請求仍拒收 inputText |
| 產生型別同步、mypy、前端 build | 通過 |
| 非 UTF-8 mode、C locale、EncodingWarning 視為錯誤 | 67 項 Python tests 通過；不是 Windows 實機測試 |

測試涵蓋確認前不生成、文字優先／預設快照、相容性衝突不修補、三類問題、非法抽取／請求、來源 ID、手動修正來源紀錄、保存失敗、deadline／晚到、取消／改字／模式／切頁、晚到生成、重試不重解讀及舊後端提示。測試替身與人工範例不作真實模型證據。

## 真實驗收與限制

[自然語言 Verification Log](../../school/verification/NATURAL_LANGUAGE_LOG.md) 引用完整原始紀錄，另有 [HTTP 真實驗收結果](../../../evaluation/natural-language-live-results.json)。使用既有本機 Gemini 設定，解讀 Prompt `interpretation-v1.0`，生成 Prompt `planner-v2.1-strict`，實際模型為紀錄記載的 `gemini-3.6-flash`。

完整中文需求在 IAB 瀏覽器完成真實解讀 → 五項預覽 → 確認 → 真實生成 → D → 四小節 UI；並操作啟用聲音、播放、從頭重播、停止。狀態分別顯示正在播放／停止後聲音已啟用，[畫面](evidence/natural-language/real-generation-stopped.png) 可查。**未取得揚聲器錄音／聽感量測，不能宣稱實際可聽品質已驗**。

「做個節奏」真實解讀顯示五項預設，確認後生成成功；矛盾 BPM、不支援八小節鋼琴／swing 均真實回 needs_revision，沒有呼叫後續生成。這是小樣本操作驗收，不能推論所有自然語言理解率或音樂品質。

待確認：另一位組員重現、實際聽感、Windows 實機、更多自然語言失敗與人工曲風評估、英文展示／錄影。本輪之前與外部新增的未追蹤紀錄目錄均保留，未擅自納入本次提交或推論其 UI 驗收結果。
