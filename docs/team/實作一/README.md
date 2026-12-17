# 實作一｜MIDI 匯入、Pad 跟打與結果介面

交付流程為「選現有節奏或匯入 MIDI → 預覽 → 跟打 → 評分 → 取得下一步建議 → 查看歷程」。在現有 Practice 頁實作，沿用節奏格、音效預載、播放及 API adapter。[團隊入口](../README.md) · [共用 API](../../../contracts/API.md#期末跟打與建議-api) · [驗收](../驗證/README.md)

這份文件保存期末分工與初版驗收規格。操作畫面與現行行為請參考 [Practice 使用說明](../../../src/practice/README.md) 與 [期末驗證](../../school/verification/FINAL.md)。

## 1. 用共用範例跟打

- 先用現有 fixture 的四小節節奏完成播放、停止、重播、跟打與結果畫面。真實模式可使用規則驗證通過的生成節奏，或使用者確認且符合結構規則的匯入節奏。未驗證的模型實驗結果維持預覽狀態。[共用人工範例](../../../contracts/examples/README.md)
- 提供「連接 MIDI」和輸入裝置選擇。沿用 Web MIDI 與 `parseNoteMessage`，用 MIDI Learn 綁定三個鼓件，綁定鍵為裝置、Channel、Note。使用者要先完成目前譜面所需鼓件的綁定；同一組輸入只能對應一種鼓。瀏覽器不支援、權限被拒或綁定缺失時顯示原因和重新連接入口。[MIDI 程式入口](../../../src/midi.ts)
- 「播放」為示範，「開始跟打」會凍結該次節奏、BPM 與綁定，先倒數四拍，再高亮當前格線。跟打時播放節拍器並即時回饋 Pad 聲音，鼓譜示範音留在播放模式。在排程第一拍時用 AudioContext 與瀏覽器單調時鐘的對應取 `startPerfMs`，用 `MIDIMessageEvent.timeStamp - startPerfMs` 得到毫秒。已有 `getOutputTimestamp()` 且可用時取同組 `contextTime`／`performanceTime` 換算，否則在排程時取 `currentTime` 與 `performance.now()` 同步換算。第一版不加入手動延遲校準，記錄實機環境。
- 只收已綁定的正力度 Note On，且 `0 <= timeMs < durationMs`。不把動畫時間、倒數或音尾算進去。視窗失焦、MIDI 斷線、切頁或按取消時停止並捨棄未完成嘗試，畫面允許重新開始。下一次跟打建立新的嘗試 ID。[計時與配對規則](../../../contracts/RULES.md#評分-v1)

## 2. 瀏覽器內簡化 MIDI

- 以檔案選擇器讀取 `.mid`／`.midi`，使用 `midi-file` 的 `parseMidi` 解析 PPQ Format 0／1。預覽顯示檔案格式、軌數、PPQ 與選段拍數。列出含正力度 Note On 的 track／channel，單一選項可預選。先按各 track 的 delta tick 算絕對 tick，再依選取的 track／channel 擷取。全檔 tempo／拍號可來自其他 track。SMPTE、Format 2 和解析失敗顯示錯誤。
- 起始小節採畫面 1 起算。以四拍為一小節，取起始小節起的半開區間 16 拍。短素材補尾端休止。拍號缺少時顯示待確認 4/4。選段適用的拍號若為非 4/4，或區間內拍號／tempo 有變動，請使用者改選區間。若只有固定 tempo，將其四捨五入後供使用者確認整數 BPM。若沒有 tempo 或四捨五入後超出 40–200，留空要求填寫有效值。
- 列出選段各 note 編號及次數，每個須明確指定 Kick、Snare、Hi-Hat 或「略過」。AD2 和實體 Pad 的映射分開設定。原始 MIDI 留在瀏覽器，使用者確認後只交給評分 API 轉換後的 `PracticePattern` 與打擊紀錄。
- 用四分之一拍量化，相同距離往較晚格，區間內量化結果上限為 15.75 拍。保留原力度。同拍同鼓只留力度最高的一擊，力度相同留來源較早的一擊。排序依 beat，再依 Kick、Snare、Hi-Hat。顯示移動、合併、略過及最終鼓點數。全略過或譜為空時停用確認。匯入的譜沿用現有 `PracticePattern` v1，限三鼓件、四小節、4/4。[匯入轉換規則](../../../contracts/RULES.md#期末-midi-簡化與跟打時間)

## 3. 結果、建議與歷程

- 正常完成後，依捕捉順序送評分 body 與 `X-SYNQit-Attempt-Id`。追蹤請求所屬嘗試，避免連點。網路失敗可重送相同 ID 及原 body。新嘗試或離頁後，舊回應不得覆蓋當前畫面。
- 用 `ScoreResult` 顯示命中率、命中、漏打、多打、平均絕對偏差。以原譜及實際事件索引標示結果。正偏差顯示晚、負偏差顯示早，0 顯示準時。沒有命中時平均偏差顯示「無命中資料」。
- 評分成功後，以回傳的 `requestId` 請求建議。建議通過後顯示原因及「用此建議再練一次」，使用回應的 `nextPattern`。建議錯誤時保留評分，可再次請求建議。歷程載入最近 20 筆，顯示日期、BPM、練習時長、結果與已查證建議。空列表顯示「尚無練習紀錄」。
- 用共用 score JSON 先測 adapter 和結果畫面。完成後和實作二使用同一版本跑通「匯入／既有節奏 → 跟打 → 真實 API → 查證建議 → 歷程」，一起處理接線問題，再交驗證者。[請求、回應與錯誤](../../../contracts/API.md#期末跟打與建議-api)
