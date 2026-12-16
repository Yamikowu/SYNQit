# Contract v2 共用人工範例

全部是人工開發資料，不是模型結果或商業歌曲轉譜，不能當真實 AI 失敗案例。沒有來源鼓譜依賴。

| 檔案 | 用途 |
| --- | --- |
| options-response.json | 三曲風、兩程度、三 focus、可用鼓聲與 BPM 邊界 |
| practice-request.json | rock / beginner / 80 BPM / steady_backbeat / 三種鼓聲 |
| planner-candidate.json | 有效四小節候選（48 事件），用來做畫面/驗證 |
| generation-success.json | version=2 成功、原請求回顯；內層 pattern.version=1 |
| generation-failure.json | focus 未符合的 422 ApiFailure |
| score-request.json / score-result.json / score-success.json | P1 評分，一漏擊一額外，其餘延後 20ms；ScoreResult.version=1 |
| invalid-out-of-range.json / invalid-instrument.json | Schema 無效：beat=16 / crash |
| invalid-too-dense.json | Schema 合法，但 beginner 出現 0.25 拍 |
| invalid-focus.json | 缺少 beat=9 的 Snare，不符 steady_backbeat |
| invalid-duplicate.json | 同拍同樂器重複 |
| invalid-request-focus.json | 形狀合法，但選 steady_backbeat 卻沒允許 snare；B 應在呼叫模型前拒絕 |
| request-snare-only.json / invalid-not-allowed.json | 有效子集合請求搭配違反鼓聲限制的候選，D 應拒絕 |

manifest.json 定義 Schema 結果、主要驗證錯誤、必要時對應 requestFile。expectedValidationCode 表示至少包含該錯誤，可能同時有其他錯誤。expectedRequestError 是 B 的輸入語意錯誤，不是 D 候選錯誤。

v1 的 song-excerpt、songs-response、invalid-missing-kick 已刪除；不要再用舊檔案做新分支。

## 自然語言新增範例

`interpretation-request`／`ready`／`defaults`／`revision`／`extraction`／`error` 均為人工 Contract 範例，不是真實模型證據。既有 fixtures 全數保留；解讀與生成使用不同 clientRequestId，生成來源透過 API header 關聯。

`generation-unverified.json` 是未驗證實驗回應的人工範例，不是真實模型紀錄；沒有 validation／passed，只有 verification.status=skipped。

## 評分後的建議與歷程

`advice-request.json`／`advice-success.json`／`advice-failure.json`、`attempt-evidence.json` 與 `practice-attempts.json`／`practice-attempts-empty.json` 供 adapter 對接。成功例沿用評分範例的 47 命中、1 漏打、1 多打、47 晚拍，建議降至 70 BPM；時長仍以原 80 BPM 的 16 拍計為 12000 ms。

`advice-forged-evidence.json` 結構合法，刻意引用 lateCount=4；搭配實測 lateCount=0 的準時嘗試時必須被 Host 拒絕。manifest 的 schemaValid 不代表通過證據與行動條件。這些皆為人工資料；可重跑的受控案例見 `python -m evaluation.verify_practice`。
