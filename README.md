# MiDiD Phase 0

最小 Web MIDI → 4×4 Pad → Web Audio Sample 技術驗證原型。詳細範圍見 [Phase 0 brief](docs/phase/phase-0-core-validation.md)。

## 啟動

需要 Node.js 20.19+ 或 22.12+。在專案根目錄執行：

```sh
npm install
npm run dev
```

開啟終端顯示的 `http://127.0.0.1:5173/`。建議用桌面版 Chrome、localhost 與有線 MIDI Controller；瀏覽器、OS 和設備支援情形需以實測為準。

## 使用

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

實機測試步驟與結果記在 [Phase 0 測試紀錄](docs/phase/phase-0-test-record.md)。

## Sample 來源

`public/samples/phase0-kick.wav` 為此專案以 `scripts/generate-sample.py` 原創合成的短音效，採 CC0 釋出。可用 `python3 scripts/generate-sample.py` 重建。
