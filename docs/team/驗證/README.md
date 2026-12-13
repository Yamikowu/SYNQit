# 驗證｜匯入、跟打、跨端流程與 System 2

從兩位實作者共同交付的同一 Git 版本執行。準備可用 Web MIDI 的瀏覽器、實體 Pad 和測試模型設定。記錄 Git 版本、環境、素材、請求／嘗試 ID、預期與實際結果。[啟動方式](../../../README.md) · [團隊入口](../README.md) · [API 契約](../../../contracts/API.md#期末跟打與建議-api待實作)

## 匯入與跟打

| 測項 | 操作與預期 |
| --- | --- |
| 真實 MIDI 樣本 | 開啟 `AD2Beat.mid`。應顯示 Format 0、單軌、Channel 1、960 PPQ、16 拍、36 擊。Note 61／62／64／65／72 分別顯示 24／1／9／1／1 擊。BPM 與拍號未寫入檔案，操作人確認 4/4 並填寫 BPM。 |
| 決定性預覽 | 測試時手動設 80 BPM，令 64→Kick、61→Snare、62→Hi-Hat、65／72→略過。預期略過 2、移動 30、合併移除 4、保留 30 擊。移動數在去重前統計，可和合併重疊。此對應專供驗收。確認實際播放與顯示使用預覽的同一份譜。 |
| 匯入邊界 | 無法解析、缺 BPM 確認、缺映射及全部略過時提示並停用確認。用原創樣本覆蓋 Format 1 tempo 軌、區間內變速、非 4/4、等距往後、末格 15.75 與同鼓取較強力度。 |
| 真實 Pad | 選裝置，敲 Pad 完成綁定。啟動後確認倒數不計分。以已知先後順序敲三鼓件，結果顯示不同的鼓件與早／晚拍。另測未綁定 Note、Note Off、權限被拒、斷線、取消與切頁。 |
| 接線與重試 | 模擬評分失敗，重送原樣本與同一 header ID 後只有一筆歷程。新嘗試開始後，晚到回應不得蓋掉畫面。模擬建議失敗，評分仍可查，重試建議成功後可用下一版練習再打一次。 |
| 重啟與驗收 | 重啟 Host，歷程仍按新到舊顯示，最近 20 筆與已查證建議可正常讀取。完成整條流程並記錄 API 與 UI 證據。 |

[本機 AD2Beat.mid](../../midi/AD2Beat.mid) 用於匯入核對。公開 repo 的可重跑測試用原創 MIDI 與現有人工 JSON。這份 AD2 樣本是否隨公開版本分享，依團隊確認的來源與權利處理。

## 評分與共用資料

- 送既有 `score-request.json`。預期 48 個目標、48 次打擊、47 命中、1 漏打、1 多打、命中率 47/48。所有命中為 +20 ms，平均絕對偏差為 20 ms。漏打與多打索引均為 47。比對實際結果與既有 JSON，`requestId` 允許與範例不同。[請求](../../../contracts/examples/score-request.json) · [結果](../../../contracts/examples/score-result.json)
- 增加空陣列、亂序、同鼓同時敲兩次、兩個候選等距與時間窗邊界。空陣列為全漏打且平均偏差 `null`，正好 ±100 ms 可命中。額外敲擊獨立計數，同一輸入最多配一次，索引保留原順序。
- 非法 JSON、重複譜面事件、譜面亂序、負時間、非有限數值或超出 options 範圍應回 `400 INVALID_REQUEST`。同一嘗試 header 搭不同 payload 回 400。測非 JSON／HTTP 狀態與 envelope 不一致的 UI 錯誤。內部錯誤應回安全的 500。[規則](../../../contracts/RULES.md#評分-v1)

## System 1 → System 2 的三個案例

| 案例 | 重現與預期 |
| --- | --- |
| V1-01 非法力度與拍點 | 保存原有 baseline 生成結果，經實際 MCP Client 呼叫 `validate_practice`。期待 `SCHEMA_INVALID`，記錄首個 path 及阻止播放的結果；另驗保存的對照片段。 |
| V1-02 必要拍點缺失 | 先用原件重驗並記錄 Schema 會先拒絕。再用既有 `invalid-focus.json` 與 `practice-request.json` 組成 Schema 合法的受控案例，預期 `FOCUS_REQUIREMENT_MISSING`。用歷史 strict 原件跑同設定比較。 |
| V1-03 建議引用了不存在的慢拍 | 用人工準時打擊記錄得到 `lateCount=0`。保存模型在未查證時聲稱有慢拍的真實輸出，或明示以注入輸出重現，提案引用 `lateCount=4`。檢查 MCP 查得 0、Verifier 與 Host 拒絕錯誤提案。合法修正才回成功，持續錯誤則 422，原評分與歷程仍可查。若尚未取得真實模型失敗，案例保持「受控重現／待真實案例」狀態。 |

[既有 V1-01／V1-02 原件與對照](../../school/verification/VERIFICATION_LOG.md) · [受控 focus 範例](../../../contracts/examples/invalid-focus.json)

每案記錄來源、版本、提示、工具呼叫、診斷、修正與結果。前後對照使用同一案例輸入，標出歷史原件、受控注入、正式模型與人工判讀。版本改變與供應商錯誤另記。合併後由驗證者獨立重測，把結果寫進期末 Verification Log。[證據欄位指南](../../school/verification/README.md)
