# 實作與驗收狀態

[使用方式](usage.md) · [執行架構](architecture.md) · [期末驗證與重現](../school/verification/FINAL.md)

## 已實作

| 功能 | 現況 |
| --- | --- |
| 練習節奏 | 以對話或固定條件生成四小節鼓譜，也可選用人工範例或在瀏覽器匯入 MIDI |
| 規則驗證 | 開啟 D 時檢查生成譜與要求。可按規則修補特定缺拍並重驗；跳過或遭拒的候選供預覽 |
| 跟打與評分 | 鍵盤或 MIDI Pad 拍點由前端捕捉；FastAPI 使用確定性規則計分，SQLite 保存原譜、打擊與評分 |
| AI 回饋與建議 | Host 透過 stdio MCP 為 Tutor 與 Verifier 各自取證，再核對引用與速度。可回傳文字回饋或另附下一輪譜面 |
| 歷程 | Practice 可查看後端保存的評分與建議。生成對話與草稿則留在瀏覽器本機 |
| 自由演奏 | Layout、Controller 綁定、Sample、Play 和 MIDI Out 可使用。設備接線與端到端出聲延遲另有實測範圍 |

路由、回應與歷史相容端點見 [API 契約](../../contracts/API.md)。供應商可依 [模型設定](providers.md) 選擇；`.env.example` 示範 OpenRouter／Gemini 2.5 Flash-Lite。

## 驗收證據

- [期末驗證](../school/verification/FINAL.md) 記錄三個 System 1 → System 2 案例、鍵盤瀏覽器流程與已保存的真實模型觀測。
- [跟打建議逐拍紀錄](../school/verification/TIMING_ADVICE.md) 描述逐拍診斷、模型判讀錯誤與受控修正。
- [模型與效能評估](../../evaluation/README.md) 提供離線重播、量測方式及模型選型標準。
- [2026-11-01 對話驗收](conversation.md#實際驗收2026-11-01) 與[歷史證據](../evidence/README.md) 保留當時的模型、版本與核對結果。

## 尚待量測

實體 Pad 與外接 DAW 音訊、敲擊到出聲延遲、人工試聽品質、跨模型的節奏與建議品質，以及使用者多次跟打後的學習效果。
