# 跟打建議的逐拍查證

2026-12-16 · SYNQit · 兩筆既有跟打，重播時用原譜、原 BPM 與原始打擊時間重新評分，逐項核對與保存結果相同。命中以 ±100 ms 配對，以下逐拍分類以 ±30 ms 判為準時。

| 案例 | 原速及命中 | 第 1 至 4 小節的晚拍 | 其他觀察 |
| --- | --- | --- | --- |
| A | 60 BPM，55／56（98.2%） | 7、9、1、0 | 首拍大鼓漏打，第 4 小節有 5 次打早 |
| B | 70 BPM，24／24（100%） | 4、3、2、2 | 四個小節都有晚拍，沒有漏打或多打 |

A 的原始現場建議使用 Gemini 2.5 Flash-Lite，Tutor 提出 **50 BPM 練完整段**，Verifier 與 Host 都通過。B 沒有既存建議。用相同的 v1.0 提示與舊 MCP 總表，在本機 Qwen3.5 9B 重播 B 時，Tutor 提出 **60 BPM 練完整段**，Verifier 與 Host 也都通過。A 的現場與本機比較跨模型，適合展示案例歷程。B 的 v1 與 v2 可在同一個本機模型對照。

## System 2 如何查證

1. Tutor 透過 Host 取得 MCP 的總表與逐拍資料，自行選擇速度、片段、鼓件和代表性拍點。
2. Verifier 透過 Host 重查這兩個 MCP 工具，判斷引用是否相符、練法是否有證據。
3. Host 強制核對事件索引、時間分類、來源範圍與速度。若有問題，保留提案與診斷，讓 Tutor 修正一次。通過後由 Host 從來源譜面取樣並循環成四小節。

舊總表會把任何正偏差都算進 `lateCount`，所以 A 在舊提案被引用為 31 次晚拍。新逐拍資料可看出其中有 17 次超出 +30 ms，而且其中 16 次在前兩小節。這讓查證可追到實際問題發生的位置。

## 真實模型觀測

本機 Qwen3.5 9B 用 v2.2 提示回放 A，第一輪 Tutor 仍提出 50 BPM 練完整段。Verifier 重新取得 MCP 逐拍資料後拒絕，理由包括建議忽略了第四小節的早拍，以及只引用晚拍與漏打來支持整段降速。Host 拒絕第一輪。第二輪 Tutor 改成維持 60 BPM 練完整段，最後一輪 Verifier 呼叫逾時，該次回放沒有核准建議。Verifier 第一輪也一度質疑 50 BPM 的算式，隨後在同一回覆中修正。實際判斷以 Host 的數值核對及保留的模型原文為準。

B 的 v2.2 第一輪仍提出降到 60 BPM，Verifier 拒絕後 Tutor 第二輪仍選 60 BPM，最後一輪 Verifier 呼叫逾時。這兩次的改進是原本直接通過的降速進入了逐拍查證，尚未取得兩筆都由模型產生且獲核准的不同練法。

回放也暴露 Verifier 將事件索引誤當拍數的問題。v2.3 從 Verifier 這一輪重新取得的 MCP 結果中，把引用的實際拍點和是否落在練習範圍內列出。Host 仍以確定性規則檢查範圍。

- v2.3 復判以 v2.2 留存的 Tutor 提案開始，Verifier 重新向 MCP 取證並呼叫本機模型。A 的兩輪提案均未獲 Verifier 批准。B 第一輪 Verifier 把引用的代表性事件筆數和整次練習的晚拍總數混在一起，第二輪也拒絕。兩筆 API 都回 422。這些是本機模型的判讀問題，應與 Host 成功擋下錯誤引用的受控結果分開看。
- [本機 Verifier 第一輪原始決定](../../../evaluation/records/timing-advice-20261216-v22/5d14724092fa44daa518259a2a89d152/advice/cf51460f162246368dfdd835bca1b51d/round-1-verifier-parsed.json)
- [Host 第一輪判定](../../../evaluation/records/timing-advice-20261216-v22/5d14724092fa44daa518259a2a89d152/advice/cf51460f162246368dfdd835bca1b51d/round-1-host-validation.json)
- [本機 Tutor 第二輪提案](../../../evaluation/records/timing-advice-20261216-v22/5d14724092fa44daa518259a2a89d152/advice/cf51460f162246368dfdd835bca1b51d/round-2-tutor-parsed.json)
- [v2.2 兩筆回放及查證結果](../../../evaluation/records/timing-advice-20261216-v22/summary.json)
- [v2.3 兩筆復判及查證結果](../../../evaluation/records/timing-advice-20261216-lookup/summary.json)

## 受控查證結果

| 案例 | 對照用練法 | API 結果 |
| --- | --- | --- |
| A | 維持 **60 BPM**，循環第一小節的大鼓，針對漏掉的進拍 | 首次提案把原譜事件 0 的 `missed` 引成 `late`。即使注入的 Verifier 回覆批准，Host 仍指出 `/drill/citations/0/timing` 並拒絕。修正後回 200。 |
| B | 維持 **70 BPM**，練完整段，引用四小節各一個晚拍 | MCP 引用核對通過，回 200。 |

受控組的提案及 Verifier 回覆由測試程式注入，評分、MCP 子程序、Host 拒絕與修正、下一段譜面生成皆走正式程式。這組可展示系統如何處理不同練法及錯誤引用。真實模型觀測另外列出。

## 執行與證據

原始紀錄留在本機。案例 A 的原評分 ID 為 `6f6cc1d5cf2d4159a5def72422bfb98c`，案例 B 為 `15c1278ebf7c4b68b2495395287e05cc`。在原資料所在的工作區，從專案根目錄執行下列指令可在新的 SQLite 與證據目錄重播。

```sh
python -m evaluation.replay_timing_advice --controlled
python -m evaluation.replay_timing_advice
```

第二個指令向本機 Ollama 的 `127.0.0.1:11434` 呼叫已安裝的 `qwen3.5:9b`。輸出保留逐輪 MCP 回應、模型原文、Verifier 決定和 Host 診斷。

軟體檢查通過 150 項 Python 測試、134 項前端測試，另通過契約同步、mypy 與前端建置。

- [本機原始 A 提案](../../../evaluation/records/6f6cc1d5cf2d4159a5def72422bfb98c/advice/a508dceb0a1f4565a7bf2d9922be9197/round-1-tutor-parsed.json)
- [受控對照摘要](../../../evaluation/records/timing-advice-20261216-controlled-lookup/summary.json)

兩筆實打的節奏與速度都有差異，這是案例對照。練法對下一輪表現的實際效果仍待跟打驗證。
