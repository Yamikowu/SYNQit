# 現有功能操作與啟動

[目前實作／驗收](STATUS.md) · [文件導覽](../README.md) · [現有架構](architecture.md) · [團隊分工](../team/README.md)

Practice對話已可直接送出、接續修改、回看律動與本機保存；D開啟且通過才可播放，關閉只預覽。既有Layout／Bind／Play／MIDI Out保留，新增跟練／評分未實作。

## 啟動

使用 Node.js **24.22.1 LTS**（包含 [2026-10-21 安全修補](https://nodejs.org/en/blog/release/v24.22.1)）。`.nvmrc` 與 `.node-version` 固定開發版本；`package.json` 的 `engines.node` 允許 24.22.1 以上的 24.x 修補版本。在專案根目錄執行：

```sh
nvm install
nvm use
npm ci
npm run dev
```

開啟終端顯示的 `http://127.0.0.1:5173/`。建議用桌面版 Chrome、localhost 與有線 MIDI Controller；瀏覽器、OS 和設備支援情形需以實測為準。

若未使用 nvm，請透過自己的版本管理工具安裝並選用上述版本。變更 Node.js 後，以 `node --version` 確認實際版本，再執行 `npm ci`、`npm run build` 和 `npm test`。

### Docker、CI 與部署

目前儲存庫沒有 Dockerfile、Compose、CI workflow 或部署平台設定，無法從專案確認外部建置機器的 Node.js 版本。日後設定 Docker、CI 或託管平台的建置環境時，請使用 Node.js 24.22.1，並在升級安全修補時同步更新版本檔。建置流程為 `npm ci` → `npm run build`，既有自動測試為 `npm test`。

前端部署產物為dist，靜態檔案服務本身不需要Node runtime；Practice另外需要Python API與反向代理。npm run preview僅檢查前端建置，不啟動後端。

## Python API 與 Practice

先依 [B啟動](b-server/HANDOFF.md#啟動)建Python環境、首次建立.env、在後端填OPENROUTER_API_KEY，再以另一終端python -m server啟動8000。範例選低價付費Gemini Flash Lite，會按量計費；npm run dev本身不啟後端。正式部署須同時提供Python服務與/api反向代理，僅放dist無法生成。

進Practice輸入需求按「送出」，可接續「降到70 BPM」。回覆留在對話區，譜面在律動區；每段可回看，下一次修改參考所選譜面。新對話清除目前本機上下文並取消在途請求；同瀏覽器／同網址重整可恢復、不自動播放。近期上下文裁切、最多50組與儲存失敗提示見 [對話說明](b-server/CONVERSATION.md)。

D開啟檢查本次候選，通過後啟用聲音即可播放／停止／重播；關閉時只預覽、不播放。D拒絕與理解錯誤不同，不能用D通過保證語意或音樂品質。網路／供應商／格式錯誤可手動重試，沒有人工成功fallback。

## Phase 1：Layout 編輯

1. 預設 4×4 Trigger 範例可直接編輯。按「新增 Trigger」加入項目；在畫布空白處拖曳可框選，`Shift` + 點擊可增減選取，`⌘/Ctrl+A` 全選、`Esc` 取消選取。拖曳 Pad 移動、拖曳右下角縮放，或在右側輸入標籤、Pad 顏色、座標及尺寸；多選時可一起修改寬、高。選取後可按「複製／貼上」或使用 `⌘/Ctrl+C`、`⌘/Ctrl+V`，複製的 Pad 會取得新 ID，不複製輸入及 Sample 綁定。Layout 修改可用「撤銷／重做」或 `⌘/Ctrl+Z`、`⌘/Ctrl+Shift+Z`（也支援 `Ctrl+Y`）回退；一次拖曳只算一筆。新建 Pad 預設為中性灰的方形發光面板；各 Pad 可分別選色。
2. 可切換格線顯示、Snap 與格線尺寸。Auto Arrange 排列選取項目；未選取時排列全部，且會避開未選取的 Trigger。放不下時保持原狀並顯示提示。
3. 按「儲存」會一起儲存 Layout 與 Phase 2 綁定設定。重新整理後自動載入最後一次存檔；「載入」可捨棄未儲存的工作內容並恢復存檔，頁面會先要求確認。僅管理一份本機 Layout。

畫布使用 960 × 600 邏輯座標，視窗縮放不改變存檔數值。Layout 記錄 Trigger 的 ID、標籤、顏色、位置與尺寸；舊存檔沒有顏色時會補上中性灰。綁定與聲音另存於 Controller Profile。測試結果見 [Phase 1 測試紀錄](../archive/phases/phase-1-test-record.md)。

## Phase 2：綁定、Sample 與 Play

1. 在「Layout 編輯」建立或調整 Trigger；前往「綁定與 Sample」並點選要設定的 Trigger。
2. 要綁 MIDI，先按「連接 MIDI」授權並選 Input，接著按「MIDI Learn」敲擊 Controller。畫面會儲存實際收到的 Channel 與 Note。若尚無實體設備，可先按「設定按鍵」綁電腦鍵盤；輸入框取得焦點時不會演奏。
3. 選擇「單次播放」或「按住播放，放開停止」，再從內建 Kick、Snare、Hi-Hat 選擇音效，或上傳／錄製 Sample。上傳檔案與錄音需可由目前瀏覽器解碼，最大 10 MB／30 秒。可 Preview、設定起訖秒數與音量。錄音需麥克風權限；若拒絕，其他播放方式仍可使用。
4. 按「儲存工作空間」。Layout／Profile 存於此瀏覽器的 `localStorage`；自訂音檔 Blob 存於 IndexedDB。清除網站資料會刪除這些本機內容。
5. 切到「Play」，按「啟用聲音」，即可敲已綁定的 Controller／鍵盤，或點按畫面上的 Trigger。聲音由**網頁**的音訊輸出播放；每次重新整理都須重新啟用聲音。鍵盤與畫面點按使用固定力度 100，MIDI 使用設備提供的 Velocity。

同一份 Profile 中，一組 Channel + Note 或一個鍵盤鍵位只會綁定一個 Trigger；衝突時可明確選擇取代。沒有指派 Sample 的 Trigger 只會高亮，不會偷播 Phase 0 音效。自訂 Sample 被任何 Trigger 使用時不能刪除。測試結果與尚待實機驗證的項目見 [Phase 2 測試紀錄](../archive/phases/phase-2-test-record.md)。

「按住播放」適合需要放開即停的 Trigger：MIDI Note Off、鍵盤放開或畫面放開會停止該次播放；音檔若先播完，不會自動循環。既有 Trigger 預設維持單次播放，避免短敲時截斷鼓聲。

## Phase 2.5：MIDI Out／DAW 路由

1. 在「綁定與 Sample」選 Trigger，開啟「啟用此 Trigger 的 MIDI Out」，設定輸出 Channel（1–16）與 Note（0–127）。可保留 Sample 指派，並用「啟用 Sample 輸出」決定是否同時由網頁播放。
2. 在 macOS 的 Logic Pro 可先嘗試啟用 Logic Pro Virtual In，或在 Audio MIDI Setup 啟用 IAC Driver 並建立 Bus。啟動虛擬端口後，回到 SYNQit 按「連接 MIDI」，在「選擇 MIDI Output」選對應端口。
3. 切到 Play，按「啟用 MIDI 路由」。敲已綁定的 Controller／鍵盤，或點按 Trigger；Note On 依各 Trigger 的輸出設定送出，放開時送 Note Off。MIDI Out 不要求先啟用網頁聲音。要停止時按「停止 MIDI 路由」或「停止所有輸出音符」。
4. 重新整理後，輸出 Channel／Note 與各 Trigger 的開關會恢復；Output 端口與路由啟用狀態不會自動恢復。端口斷線或視窗失焦時路由會停止。若 Note Off 因斷線無法送達，需在 DAW 停止殘留音符，再重新選擇端口並啟用路由。

此階段的網頁功能與尚待 Logic Pro 實機驗證項目見 [Phase 2.5 測試紀錄](../archive/phases/phase-2-5-test-record.md)。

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

實機測試步驟與結果記在 [Phase 0 測試紀錄](../archive/phases/phase-0-test-record.md)。

## Sample 來源

`public/samples/phase0-kick.wav` 為此專案以 `scripts/generate-sample.py` 原創合成；`phase2-snare.wav` 與 `phase2-hat.wav` 由 `scripts/generate-phase2-samples.py` 原創合成。三個內建音效均採 CC0 釋出，可由對應腳本重建。

OpenRouter 免費模型的後端設定與金鑰缺口見 [專用說明](b-server/OPENROUTER.md)；更換供應商後重啟 Python 服務，前端入口與 D 開關不變。
