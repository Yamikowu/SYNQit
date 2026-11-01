# SYNQit — 90-second Real Demo Recording Script

狀態：待錄製。此檔是操作腳本，不是已完成的影片。使用最新多輪對話介面、真實後端與模型，Rule Validator 保持開啟。

| 影片時間 | 實際操作 | 英文字幕／旁白 |
|---|---|---|
| 0–8 s | 顯示 Practice、新對話、Rule Validator 已開啟；避免露出金鑰或環境檔 | Real model generation with rule verification enabled |
| 8–20 s | 輸入「80 BPM 的初學 Funk，練反拍 Hi-Hat，只用大鼓、小鼓和 Hi-Hat。」並送出 | Request an 80 BPM beginner Funk exercise |
| 20–35 s | 等待真實回應，顯示 Rule Validator 通過、四小節譜及速度 | The candidate is checked before playback |
| 35–50 s | 啟用聲音、播放至少數拍、停止；保留 5–8 秒原音 | Listen to the verified pattern |
| 50–65 s | 輸入「降到70 BPM，其他保持一樣」；等待真實回應 | Change only the tempo to 70 BPM |
| 65–78 s | 顯示 Rule Validator 通過與 70 BPM；核對事件未變後才說明 | Tempo revised; compare the event array |
| 78–90 s | 回看第一段80 BPM，再切回第二段70 BPM | Revisit an earlier pattern without another model call |

## Recording and edit checks

- 目標 1920×1080 或更高、16:9；放大介面到文字與譜面清楚。
- 實際錄製可較長，再剪成約90秒。等待如剪短，畫面標示 “Model wait shortened”。
- 全程保留同一段對話的 requestId／原始結果，不將不同執行拼成一次。
- 若模型拒絕、供應商失敗或 Rule Validator 未通過，保留原件並重新錄製一次完整成功流程；不得改造結果。
- 檢查前後事件陣列，只有完全相同才說 “The event array is unchanged”。不符時標示差異，不照讀成功描述。
- 若未能擷取實際鼓聲，不能宣稱聲音已錄好或補人工音效冒稱原音。
- 本次只準備錄影腳本，未執行新的模型呼叫。
- 不覆蓋歷史證據，不把 fixture 模式當真實生成。

## Insert into slide 5

用影片取代真實截圖，移除 “RECORDING PENDING”。將講稿最後一句改為 “This demonstrates generation, playback, and a tempo-only revision.”

影片口說與播放同步計時；第5頁全部115秒，含約90秒影片。最終在展示電腦測試播放與音量，再完成8分鐘彩排。
