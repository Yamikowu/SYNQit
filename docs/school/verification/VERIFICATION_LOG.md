# Verification Log v1.0

> 歷史樣本：本文分析C於2026-10-28／29保存的Gemini資料，缺憑證段落僅是當時操作；不代表目前缺key或OpenRouter品質。當前入口見 [STATUS](../../development/STATUS.md)。


2026-10-31（Asia/Taipei）；操作者：B 整合工作／Codex。證據來源為 C PR #3 `c5c6efe` 的歷史真實紀錄，使用 D PR #2 `0db50ac` 的正式工具重驗。本輪沒有新模型呼叫，沒有修改原件。

## 重現與結果

```sh
python -m evaluation.verify_records > /tmp/synqit-record-review.json
```

逐筆結果：[record-review.json](record-review.json)。原件：`evaluation/records/raw_*.json`。原件含完整 request、時間、contractVersion、provider/model/promptVersion、rawResponse、parsedCandidate／errorCode；沒有 B requestId，故重驗報表填 null，未補造。下列 caseId 為本輪分析 ID，clientRequestId 取自原件。

| Prompt | 候選筆數 | Schema／D 通過 | 拒絕 | 供應商失敗 |
|---|---:|---:|---:|---:|
| planner-v2.0-baseline | 6 | 0/6 | 6/6 | 0 |
| planner-v2.1-strict | 7 | 7/7 | 0/7 | 另 1 筆 |

模型均為原件記載的 `gemini-3.6-flash`。總計 14 次已保存紀錄、13 個候選；整批候選通過 7/13。strict 若以包含供應商錯誤的嘗試為分母是 7/8，不能寫成所有請求 100% 成功。樣本小且非控制實驗，不能推論模型整體成功率或因果效果。原件未記耗時，生成延遲待新增實測；人工曲風品質與聽感尚未評估。

## Case V1-01：輸出符合 JSON，卻違反數值契約

- 原件：[baseline beginner offbeat_hihat](../../../evaluation/records/raw_20261029T071354Z_batch-baseline-beginner-offbeat_hihat_planner-v2.0-baseline.json)。時間 `2026-10-29T07:13:54Z`；clientRequestId：`batch-baseline-beginner-offbeat_hihat`。
- 條件：rock／beginner／80 BPM／offbeat_hihat／kick、snare、hihat；完整請求以原件為準。
- 預期：velocity 為 1–127 整數，beat 在 [0,16)。實際：velocity 為 0.8、0.85、0.9；beat 從 1.0 到 16.5。
- 正式 D 結果：`passed=false`、`SCHEMA_INVALID`，首個 velocity 錯誤即停止；未繼續做語意檢查。beat 範圍為另讀原件的分析，沒有改值再冒稱原始候選通過。
- 影響：若僅以 JSON 可解析當成功，會播放超出四小節的事件，力度也不符播放器契約。
- 原因推測：baseline 對力度尺度與拍點起算限制不足，模型採常見 0–1 力度與 1 起算拍號；這是分析，不是可證明的模型內部推理。
- 改善：strict 明列整數力度、0 起算範圍及格線，正式 UI 仍必須經 D；改善版本原件另存，不覆蓋 baseline。strict 本批 7/7 通過硬規則，未證明所有曲風品質。

## Case V1-02：拍點基準與練習重點不一致

- 原件：[baseline beginner kick_coordination](../../../evaluation/records/raw_20261029T071414Z_batch-baseline-beginner-kick_coordination_planner-v2.0-baseline.json)。時間 `2026-10-29T07:14:14Z`；clientRequestId：`batch-baseline-beginner-kick_coordination`。
- 條件：rock／beginner／80 BPM／kick_coordination／三種鼓聲。
- 預期：每小節 Kick 位於 base+0、base+2，即 0、2、4、6、8、10、12、14。
- 實際原件 Kick beats：1、3、5、7、7.5、9、9.5、11、13、14.5、15；必要拍點全缺。同拍 hihat 出現在 kick 前面，且力度為小數、最大 beat 16.5。
- 正式 D 結果仍是 Schema 階段 `SCHEMA_INVALID`；上述 focus／排序是本輪原件檢視，**不是 D 在 Schema 失敗後繼續輸出的錯誤**。
- 影響：譜面與模型文字中的「第 1、3 拍」無法按現有 0 起算契約對應，無法達成本次操作性練習重點。
- 改善：strict Prompt 明列每個必要絕對 beat、同拍排序與力度尺度；保留 [strict 同條件原件](../../../evaluation/records/raw_20261029T071611Z_batch-1-strict-beginner-kick_coordination_planner-v2.1-strict.json) 作對照，D 通過不等於專業音樂品質已評估。

## 供應商／操作錯誤另列

`raw_20261029T071752Z_*` 記載 `LLM_UNAVAILABLE`，C 交接判定為 HTTP 429 額度問題；沒有候選，不能當作幻覺或上述兩個案例。原始供應商文字以紀錄為準。

本輪瀏覽器的兩筆缺憑證嘗試（requestId `faa0d712fe834408be9ef111aa2d0e0c`、`16e553cb4d7a402ab9683a840fee9708`）保存在對應 records 子目錄，沒有呼叫模型，不能加入候選成功率分母。錯誤重試有新 requestId，播放停用。

## English presentation notes

Case 1 demonstrates that valid JSON is insufficient: the model used fractional velocities and out-of-range beats. Case 2 shows a coordinate mismatch: the generated kick positions did not meet the requested focus under our zero-based beat contract. The deterministic tool rejected both at schema validation; the additional musical-rule observations are separate analysis of the unchanged evidence. A stricter prompt improved this small saved batch, but it does not establish universal reliability. Provider quota failures are operational errors, not hallucinations.
