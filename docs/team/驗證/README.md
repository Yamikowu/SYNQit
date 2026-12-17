# 驗證｜匯入、跟打、跨端流程與 System 2

**目前先讀 [期末交接](期末交接.md)**。已備好最近一輪的去敏資料、既有 System 2 結果、海報與架構圖。交接檔列出要用你自己的 AI 完成的兩項任務，期末驗證報告和 3–5 分鐘精華導覽講稿。下方保留原有驗收細節，供重跑時查閱。

這份任務分兩階段。修正與合併期間，驗證者可以先用 AI 準備驗收表。等實作者通知合併完成並提供 `main` 的 commit SHA，再對該版本跑期末驗收。實作者負責實體 Pad 與真實模型操作，驗證者負責重跑腳本、核對操作證據、交回 Verification Log。

歷史交接規劃見 [期末交接](期末交接.md)。正式驗收結果與已知限制見 [期末驗證](../../school/verification/FINAL.md)。

## 正式階段的執行與取證

從專案根目錄依 [根目錄 README](../../../README.md) 安裝前端與 Python 開發依賴，啟用 `.venv` 後執行。記錄實際檢查的 commit 與工作樹狀態，讓案例可追溯到同一版本。

```sh
git rev-parse HEAD
npm run contracts:check
npm test
npm run build
python scripts/generate-contract-types.py --check
python -m unittest discover -s server -t .
python -m mypy
python -m evaluation.verify_practice
```

最後一條會啟動實際 MCP 子程序，重跑歷史候選與受控案例，使用離線模型替身。終端會印出本次證據目錄。用該目錄的 `summary.json` 核對 commit、診斷與 HTTP 狀態，再用案例原件確認工具查到的數字、代理判定與修正。執行原件留本機，交付去敏摘要。[原始紀錄政策](../../../evaluation/records/README.md)

實作者交接時提供下列資料，驗證者依可見證據逐項核對。

| 實作者提供 | 驗證者核對 |
| --- | --- |
| 整合 commit SHA、操作日期、瀏覽器、Pad 型號與使用的節奏 | 實機結果對應驗收版本，記下測試環境與素材。 |
| 錄影顯示匯入預覽、Pad 綁定、倒數、跟打、評分，以及跟打期間操作對話區的修正結果 | 匯入數字與下表相符，倒數與錄製流程連續，跟打狀態與節拍器一致。 |
| 「紀錄與環境」中的評分 ID、已查證建議、用建議再練一次、重啟後歷程的畫面 | 評分、建議與歷程可用同一筆 ID 或相符的紀錄辨認。真實模型結果依提供的畫面與去敏證據標記。 |

## 匯入與跟打

從 Practice 選「匯入 MIDI」或「用 AI 建立節奏」。匯入時選檔案、核對自動帶入的鼓組與速度，可先按「試聽跟打譜」，再按「使用這段節奏」。在「跟著打」區啟用聲音，可先按「聽示範」。使用綁定頁既有鍵位，或從「選擇輸入」連接 MIDI Pad，再按「開始跟打」。倒數結束後跟著節拍器打。評分出現在鼓譜下方，按「套用建議」會載入下一輪節奏，再按「開始跟打」。重啟後可從頁首的「練習歷程」核對紀錄。

| 測項 | 操作與預期 |
| --- | --- |
| 真實 MIDI 樣本 | 開啟 `AD2Beat.mid`。應顯示 Format 0、單軌、Channel 1、960 PPQ、16 拍、36 擊。Note 61／62／64／65／72 分別顯示 24／1／9／1／1 擊。BPM 與拍號未寫入檔案，操作人確認 4/4 並填寫 BPM。 |
| 決定性預覽 | 測試時手動設 80 BPM。自動鼓組應選 AD2，將 64 對應 Kick、61／65 對應 Snare、62 對應 Hi-Hat，略過 72。預期略過 1、移動 31、合併移除 4、保留 31 擊。移動數在去重前統計，可和合併重疊。在匯入區核對「試聽跟打譜」與這 31 擊相符。用 MIDI Out 按「試聽原 MIDI」時應送出原始 36 擊，包含 65 RimShot 和 72 Cymbal。 |
| 匯入邊界 | 無法解析、缺有效 BPM 或畫面預覽全部略過時提示並停用確認。測試 General MIDI 的自動對應，以及手動調整仍可覆寫預設。用原創樣本覆蓋 Format 1 tempo 軌、區間內變速、非 4/4、等距往後、末格 15.75 與同鼓取較強力度。 |
| 輸出切換 | 在「綁定與聲音」分別選 Sample 和 MIDI Out，試聽同一個 Pad，再到 Play 按相同鍵位。確認每次只走所選輸出，切換或停止時沒有殘留音符。 |
| 鍵盤跟打 | 在「綁定與聲音」設定 Kick、Snare、Hi-Hat 的鍵位，回到 Practice 後使用同一組鍵跟打並完成評分。確認缺少鼓件鍵位時會列出缺項，切到其他頁後按鍵不再送入 Practice。 |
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
| V1-01 非法力度與拍點 | 保存原有 baseline 生成結果，經實際 MCP Client 呼叫 `validate_practice`。期待 `SCHEMA_INVALID`，記錄首個 path。若另有 UI 阻止播放的證據，在同一案例補記。 |
| V1-02 必要拍點缺失 | 先用原件重驗並記錄 Schema 會先拒絕。再用既有 `invalid-focus.json` 與 `practice-request.json` 組成 Schema 合法的受控案例，預期 `FOCUS_REQUIREMENT_MISSING`。用歷史 strict 原件跑同設定比較。 |
| V1-03 建議引用了不存在的慢拍 | 用人工準時打擊記錄得到 `lateCount=0`。保存模型在未查證時聲稱有慢拍的真實輸出，或明示以注入輸出重現，提案引用 `lateCount=4`。檢查 MCP 查得 0、Verifier 與 Host 拒絕錯誤提案。合法修正才回成功，持續錯誤則 422，原評分與歷程仍可查。若尚未取得真實模型失敗，案例保持「受控重現／待真實案例」狀態。 |

[既有 V1-01／V1-02 原件與對照](../../school/verification/VERIFICATION_LOG.md) · [受控 focus 範例](../../../contracts/examples/invalid-focus.json)

每案記錄來源、版本、提示、工具呼叫、診斷、修正與結果。前後對照使用同一案例輸入，標出歷史原件、受控注入、正式模型與人工判讀。版本改變與供應商錯誤另記。合併後由驗證者獨立重跑腳本、核對實機證據，把結果寫進期末 Verification Log。[證據欄位指南](../../school/verification/README.md)
