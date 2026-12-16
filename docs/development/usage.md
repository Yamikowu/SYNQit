# 現有功能操作與啟動

[目前實作／驗收](STATUS.md) · [文件導覽](../README.md) · [現有架構](architecture.md) · [團隊分工](../team/README.md)

## 啟動與 Practice

安裝、人工範例與真實模型啟動依 [根目錄 README](../../README.md)。以 Vite 顯示的網址開啟前端，Python API 另開終端執行。正式部署需同時提供 API 與 `/api` 反向代理。

選「匯入 MIDI」或「用 AI 建立節奏」。匯入時在同一區調速度、選小節、確認鼓件，按「試聽跟打譜」。MIDI Out 已連線時也能按「試聽原 MIDI」，會送出選段的原通道、音符和力度。按「使用這段節奏」後，再用鍵盤或 Pad 跟打。AI 生成通過規則檢查後可在原本的設定區按「試聽 AI 節奏」。可以接著送出「降到 70 BPM」修改；原始回應和對話紀錄可從「AI 對話與技術詳情」查看。[對話說明](conversation.md)

## Phase 1：Layout 編輯

1. 預設 4×4 Trigger 範例可直接編輯。按「新增 Trigger」加入項目；在畫布空白處拖曳可框選，`Shift` + 點擊可增減選取，`⌘/Ctrl+A` 全選、`Esc` 取消選取。拖曳 Pad 移動、拖曳右下角縮放，或在右側輸入標籤、Pad 顏色、座標及尺寸；多選時可一起修改寬、高。選取後可按「複製／貼上」或使用 `⌘/Ctrl+C`、`⌘/Ctrl+V`，複製的 Pad 會取得新 ID，不複製輸入及 Sample 綁定。Layout 修改可用「撤銷／重做」或 `⌘/Ctrl+Z`、`⌘/Ctrl+Shift+Z`（也支援 `Ctrl+Y`）回退；一次拖曳只算一筆。新建 Pad 預設為中性灰的方形發光面板；各 Pad 可分別選色。
2. 可切換格線顯示、Snap 與格線尺寸。Auto Arrange 排列選取項目；未選取時排列全部，且會避開未選取的 Trigger。放不下時保持原狀並顯示提示。
3. 按「儲存」會一起儲存 Layout 與 Phase 2 綁定設定。重新整理後自動載入最後一次存檔；「載入」可捨棄未儲存的工作內容並恢復存檔，頁面會先要求確認。僅管理一份本機 Layout。

畫布使用 960 × 600 邏輯座標，視窗縮放不改變存檔數值。Layout 記錄 Trigger 的 ID、標籤、顏色、位置與尺寸；舊存檔沒有顏色時會補上中性灰。綁定與聲音另存於 Controller Profile。測試結果見 [Phase 1 測試紀錄](../evidence/README.md#phase-1)。

## 綁定、試聽與自由演奏

1. 在「Layout 編輯」調整 Pad，再到「綁定與聲音」選一個 Pad。按「設定按鍵」，或連接 MIDI Input 後用「MIDI Learn」。同一個按鍵或同一組輸入 Channel + Note 可綁一個 Pad。
2. 在頁首選工作空間的聲音輸出。選 Sample 時指派音檔，設定播放方式、音量和起訖位置。選 MIDI Out 時，連接並選擇 AD2／DAW 接收的端口，再設定 Pad 的輸出 Channel 和 Note。
3. 直接在綁定頁按「試聽此 Pad」。確認後按「儲存工作空間」，會保存輸出模式及兩種輸出的 Pad 設定。上傳或錄製的 Sample 留在此瀏覽器，檔案最多 10 MB／30 秒，錄音需麥克風權限。
4. 在 Play 用鍵盤、實體 Pad 或滑鼠自由演奏。Play 和 Practice 沿用同一個輸出模式和已連線的裝置。Sample 模式可單次播放或按住播放。MIDI Out 模式送出設定的 Note On，放開時送 Note Off。鍵盤與畫面點按使用力度 100，MIDI Input 沿用原始力度。

舊工作空間若已有已啟用的 MIDI Out，載入時會選用 MIDI Out。瀏覽器重整後重新選擇 MIDI Output。切換輸出、換頁與失焦會停止音符。若端口斷線而且音符仍在 DAW 發聲，請在 DAW 停止音符後重新選擇 MIDI Output。[歷史測試紀錄](../evidence/README.md#phase-2-5)

## Phase 0：MIDI 與聲音測試

先切換到「Phase 0 測試」，再依下列步驟操作：

1. 接上 Controller，按「連接 MIDI」，允許瀏覽器 MIDI 權限。
2. 從 Input 清單選擇設備。拔插後若設備 ID 改變，重新選擇。
3. 等待「Sample 已預載並解碼」，按「啟用聲音」。若頁面重整，需再次按此按鈕。
4. 敲擊送出 Note 36–51 的 Pad；畫面顯示 Pad、Channel、原始 Velocity 與時間戳。這 16 個 Note 暫時共用同一個 Sample。
5. 若設備送其他 Note，只會出現在事件紀錄，不會高亮或播放。實機 Note 範圍不同時，修改 `src/midi.ts` 的 `FIRST_PAD_NOTE`，並在測試紀錄寫下映射。

`src/audio.ts` 在頁面載入時抓取並解碼本地 WAV；每個 Note On 新建聲源，以 Velocity 控制音量。Note Off、Velocity 0 的 Note On、CC 等訊息不播放。音訊需由使用者手動啟用，畫面回饋不依賴音訊。

## 時間與測試

事件表記錄 MIDI 事件時間、進入處理函式時間、呼叫 `AudioBufferSourceNode.start()` 前的時間，以及瀏覽器提供的 base／output latency。這些值只顯示程式內時間與瀏覽器估計，**不能代表敲擊到實際出聲的端到端延遲**。後者須以外部錄影、錄音或 loopback 量測。

執行靜態與自動測試：

```sh
npm test
npm run build
```

實機測試步驟與結果記在 [Phase 0 測試紀錄](../evidence/README.md#phase-0)。

## Sample 來源

`public/samples/phase0-kick.wav` 為此專案以 `scripts/generate-sample.py` 原創合成；`phase2-snare.wav` 與 `phase2-hat.wav` 由 `scripts/generate-phase2-samples.py` 原創合成。三個內建音效均採 CC0 釋出，可由對應腳本重建。

供應商與模型設定見 [專用說明](providers.md)；更換供應商後重啟 Python 服務，前端入口與 D 開關不變。

## 同一筆輸出的離線補驗

```sh
python -m evaluation.verify_record <requestId>
```

工具讀取已保存的 request 與 candidate，另存 `d-recheck-*.json`；不重新呼叫模型、不覆寫原始 skipped 結果。無候選的供應商／解析失敗不能以此判定。歷史 C raw 批次使用 `python -m evaluation.verify_records`，兩種資料來源分開記錄。
