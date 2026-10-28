# 共用範例

全部是人工建立的開發資料，沒有真實模型執行紀錄；不可作為兩個 AI 失敗案例。原創四小節節奏不是商業歌曲轉譜。

| 檔案 | 用途 |
| --- | --- |
| song-excerpt.json | 共用原創來源，100 BPM |
| practice-request.json | beginner、80 BPM 的請求 |
| planner-candidate.json | C 需產生的候選形狀 |
| generation-success.json | A 可直接用於 UI 的成功回應，model 明確標為非真實模型 |
| generation-failure.json | 驗證失敗的 API 回應 |
| songs-response.json | 歌曲清單 |
| score-request.json / score-result.json | 演奏範例：一個漏擊、一個額外敲擊，其餘延後 20ms |
| invalid-out-of-range.json | Schema 無效：beat=16 |
| invalid-instrument.json | Schema 無效：crash |
| invalid-too-dense.json | Schema 有效，但 beginner 使用 0.25 拍，應回 OFF_DIFFICULTY_GRID |
| invalid-missing-kick.json | Schema 有效，但 beat=8 必要 Kick 缺少 |
| invalid-duplicate.json | Schema 有效，但同拍同樂器重複 |

manifest.json 記錄每個檔案對應的 $defs、預期 Schema 結果與主要驗證錯誤。語意錯誤候選可能同時觸發多條規則；expectedValidationCode 是至少應包含的錯誤，不是唯一允許錯誤。
