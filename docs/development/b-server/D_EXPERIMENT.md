# D 開關：觀察模型原始輸出

> 版本範圍：下文主要描述舊固定條件generate-practice-experiment的獨立envelope。現行文字UI走chat-practice的verify，D切換保留對話；現行路由與測試數字見 [STATUS](../STATUS.md)。


2026-10-31，B 整合工作／Codex。使用者已選擇「顯示原始輸出與可顯示譜面，暫不播放」。D 工具、三個既有 Protocol、正式成功條件與原歷史資料全部保留。

## 怎麼使用

沿用原 `.env`、`python -m server`／`npm run dev`，更新後重啟後端與前端。Practice 左側新增 **D 確定性檢查**：

- 預設勾選：原生成 API → D；通過後才能播放。
- 取消勾選：實驗端點不呼叫 D。顯示「D 未執行」；成功取得候選後，可看原始模型文字（C 有保存時）、未修補的解析候選 JSON；基本格式合法才顯示譜面。播放與重播均停用。
- 格式壞掉的候選保留文字而不畫格線。模型文字無法解析 JSON、網路／供應商或逾時仍顯示錯誤及 requestId；到該筆 records 查看保存的原文，不以假成功包裝。
- 勾回來即可恢復正式流程，不必重新加程式。切換當下取消舊作業、停止播放並清除舊模式結果，晚到成功／錯誤不會蓋新狀態。重新載入頁面預設回到 D 開啟，不永久關閉。

自然語言的理解／確認步驟與直接選項流程均可使用這個開關，解讀來源追溯保留。人工 fixture 模式不提供這個開關，也不假裝呼叫模型或 D。

**這不會節省模型呼叫或提高模型準確度**：D 本來就不呼叫模型、不修改生成結果，只負責攔截。關閉是為了觀察原有錯誤；本輪沒有換 OpenRouter，也沒有把理解／生成合成一次。Gemini 額度或服務錯誤仍需等恢復或另行設定供應商。

## 不多花一次模型呼叫，補驗同一筆輸出

複製畫面上的 requestId，在已啟用根目錄 .venv 的終端執行：

```sh
python -m evaluation.verify_record <requestId>
```

這個工具讀 `evaluation/records/<requestId>/request.json` 與 `candidate.json`，執行原 D 確定性工具，輸出 passed／errors，並另存唯一的 `d-recheck-*.json`。不重新生成、不改原候選、不把原 skipped 紀錄改成通過。可重複執行而不覆寫先前診斷。

它適用 B 已保存 candidate snapshot 的生成紀錄；C 非 JSON／連線失敗沒有候選時，不能用此工具判定音樂規則。批次 C 歷史 raw 檔仍沿用既有 `evaluation.verify_records`，不要混淆兩種來源。

## Contract 影響

原 33 個定義與既有端點維持原樣，只新增 ExperimentalGenerationSuccess／ExperimentalGenerationResponse 與人工範例，共 35 definitions／23 fixtures。新端點 `/api/generate-practice-experiment` 回 verification.status=skipped，不帶 validation；原 `/api/generate-practice` 永遠 enforced。

B 保存原始模型文字及候選並標記模式；UI 的基本格式檢查只是顯示門檻，不是 D 或完整語意驗證。重複事件可能在格線重疊，實驗判讀請以原始文字／完整 JSON 為準。HTTP 200／ok=true 只代表實驗輸出已取得，不能當準確率分子。

若要量測模型準確度，先保存所有輸出，再對**同一批**補跑 D並記分母；模型解析錯誤、D 規則錯誤、人工曲風判斷及供應商失敗分開。不要用 D 開／關各重新生成一批就把差異說成 D 改善了模型。

## 驗證結果

- 前端 80 tests 通過（新增 8），Python 77 tests 通過（新增 10）；契約、型別產生同步、mypy、build 通過。
- D spy 證明實驗模式零呼叫；同一個錯 BPM 候選在實驗端點原樣可見，在正式端點被 D 拒絕。
- 壞結構候選保留、不修補；前端明確未驗證、可格式預覽但不播放，原始文字以 React 文字顯示不執行 HTML。
- 補跑 D 不呼叫模型、不修改原件；逾時／來源 ID／供應商錯誤與切換後晚到成功／錯誤已測。
- IAB 本機 5183／8013 實測 checkbox 預設開啟、關閉實驗標示及重新開啟；[關閉畫面](evidence/d-switch-off.png)。本輪沒有新增真實模型呼叫，未把測試候選當真實模型證據。
- 既有 D 24 項測試、原選項、自然語言及播放器回歸全保留；Windows 實機與另位組員重現仍待確認。
