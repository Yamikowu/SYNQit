# Phase 2.5 測試紀錄

## 2026-10-03 軟體檢查

| 檢查 | 結果 | 範圍 |
| --- | --- | --- |
| `npm test` | 通過，24 項 | 原有 Phase 0／1／2 測試，加上 Profile V1 → V2 遷移、MIDI Out 設定驗證、Note On／Off、同音重觸發、多來源放開、Input 斷線來源釋放、停止輸出與斷線傳送失敗測試。 |
| `npm run build` | 通過 | TypeScript 與 Vite 正式建置。 |
| Codex 內建瀏覽器：新 Profile | 通過 | MIDI Out 預設關閉；可設定 Trigger 輸出 Note 64，儲存並重整後仍保留。路由狀態在新工作階段顯示未啟用。 |
| Codex 內建瀏覽器：Phase 2 操作 | 通過 | 鍵盤 KeyA 綁定仍可操作，Play 顯示路由控制；無 Sample 的 Trigger 可顯示已設定的 MIDI 輸出。 |
| Codex 內建瀏覽器：600px 視窗 | 通過版面檢查 | Bind 與 Play 的新增控制可見，工具列換行後仍可操作；未驗證實際 MIDI 傳送。 |
| 瀏覽器 console | 無警告／錯誤 | 上述操作後檢查 error／warn 訊息。 |

瀏覽器檢查使用獨立的 `localhost:5174` 測試來源，避免改動既有 `127.0.0.1:5173` 工作空間。此環境未取得可用的 MIDI Output；因此瀏覽器操作沒有證明實際 `MIDIOutput.send()` 能送進虛擬端口。自動測試使用模擬端口，只證明程式訊息與狀態處理。

## 待補的實機驗收

- 記錄 macOS、瀏覽器、MIDI Controller、虛擬 Output、Logic Pro 版本與音訊設備。確認 Output 出現在 SYNQit 清單，Logic Pro 已啟用相同的虛擬輸入。
- 以 Controller → SYNQit → Logic Pro 測原樣 Channel／Note、Remap Channel／Note、原始 Velocity、Note Off、快速連打和長按；檢查 Logic 的事件監看或 MIDI 錄音結果。
- 分別測 Sample only、MIDI only、Sample + MIDI；再測鍵盤與畫面輸入。確認 Sample 的單次／按住模式不改變 MIDI Note 長度。
- 測雙來源同音、視窗失焦、切離 Play、停止所有輸出音符、Output 斷線／重連及權限拒絕。若端口斷開時有殘留音符，記錄 DAW 端的恢復方式。
- 若要宣稱端到端延遲達到特定數值，另用外部量測記錄敲擊到 Logic 實際出聲；程式內呼叫時間不算端到端量測。

**狀態：網頁功能已實作並通過目前可執行的軟體檢查；Phase 2.5 的 Web → Virtual MIDI → Logic Pro 實機驗收尚未完成。**
