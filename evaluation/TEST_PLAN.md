# 期中整合測試計畫與執行分類

2026-10-31；B 整合工作／Codex。完整結果見 [B 交接](../docs/development/b-server/HANDOFF.md)，原始證據不以人工 fixtures 代替。

| 層次 | 測試內容 | 判定／本輪結果 |
|---|---|---|
| 共用 Contract | 請求／envelope／版本／有限數值／UTF-8 | 共用測試、型別同步通過；C locale 非 UTF-8 mode 下同樣通過，Windows 實機未測 |
| C 模組 | Prompt、解析、錯誤、原始紀錄、無候選去敏 | 9 項單元測試通過；供應商替身，不當真實模型樣本 |
| D 工具 | 所有硬規則、未知候選、不修改輸入、順序去重／長訊息 | 24 項單元測試通過；以人工資料驗工具 |
| B API | 選項、成功回顯、請求拒絕前不付費、各錯誤映射、保存失敗／逾時晚到／並行隔離 | 14 項路由測試通過；明確注入 C 替身或本機 transport，D 仍為正式工具 |
| C HTTP → B | 供應商無效文字／429／socket timeout | Postman 本機模擬三情境通過，非真實模型證據 |
| 真實歷史候選 → D | C baseline／strict 與操作失敗 | 14 筆重驗；[Log](../docs/school/verification/VERIFICATION_LOG.md) 記兩失敗案例與分母 |
| A UI 自動 | HTTP 對帳、取消／過期成功與錯誤、播放器停止／重播／失焦 | 58 項前端測試通過，含既有功能；音訊是替身 |
| 瀏覽器正式 API | 選項、缺憑證錯誤與重試、不可播放 | IAB 實測安全 503、新 requestId、無 fallback |
| 人工模式瀏覽器 | 譜面、音訊啟用／播放／重播／停止、切頁返回 | 操作與 UI 狀態已驗；不是模型成功證據，聽感未驗 |
| 新增真實模型 E2E | HTTP 模式選條件→模型→D→顯示→聲音→停止／重播／錯誤重試 | 待本機 key；不可把人工模式或舊紀錄當成新執行 |

完成新增 E2E 時保存 requestId、模型／Prompt 版本、完整 request、檢查前回應、D 結果、耗時及操作紀錄。至少另一位組員照啟動說明重現；曲風品質、聽感、備援錄影與英文彩排另記人工判定及理由。不用單純 passed=true 宣稱曲風或硬體延遲已驗。


## 自然語言擴充（2026-10-31）

新增解讀結構、缺項快照／文字優先、矛盾／不支援／歧義、確認前禁止生成、來源 ID、手動修正追溯、保存失敗／逾時／晚到，以及改字／模式切換／取消／切頁後過期結果防護。既有選項／fixtures／播放器回歸保留。前端 72、Python 67 tests 通過。

真實案例正常、缺項、矛盾、不支援已執行，正常與缺項在明確確認後生成並經 D 通過；正常案例另在 IAB 顯示與操作播放／重播／停止。原件與判定見 [自然語言 Log](../docs/school/verification/NATURAL_LANGUAGE_LOG.md)。沒有觀察到理解失敗就記未觀察到，不將 needs_revision 或人工 fixture 冒稱失敗證據。聽感／Windows／另一組員重現待驗。

## D 開關實驗

測試正式預設／略過 D／切回、錯 BPM 與壞結構原樣保存、未驗證 UI 不播放、晚到回應失效，以及同一筆補驗不重生／不覆寫。新增前端 8／Python 10 tests，總計 80／77 通過；只有測試替身及瀏覽器開關操作，沒有新增真實模型紀錄。使用 [D 實驗說明](../docs/development/b-server/D_EXPERIMENT.md) 的方法量測真實輸出，勿把 HTTP 200 當規則通過。

## OpenRouter 供應商

固定免費模型與零價格篩選、獨立 key／URL、metadata、錯誤原文保存去敏、401／402／429／HTTP 200 error、截斷／拒絕、socket timeout／同模型重試已離線驗證。Python 總計 89、前端 80 tests 通過；Postman 本機 HTTP 模擬四情境通過。官方目錄有免費端點不等於本帳號已能生成，實際解讀／生成／播放 E2E 待 OPENROUTER_API_KEY。見 [交接](../docs/development/b-server/OPENROUTER.md)。


## 直接對話生成回歸（2026-10-31）

文字入口改為 chat-practice 單次模型呼叫，舊兩階段測試僅驗舊 API／hook 相容性，主 UI 不再經理解確認。D 開／關、純文字澄清、格式／網路／期限／保存錯誤及過期回應分開驗證，見 [CHAT_ENTRY](../docs/development/b-server/CHAT_ENTRY.md) 與真實驗收索引。Fixtures 不能計入真實生成成功率。

2026-11-01 多輪回歸：前端104／Python113項通過；涵蓋上下文附帶目前譜面、回看舊譜、重整保存、不自動播放、新對話取消晚到回應、儲存損壞不覆寫與額度不足提示、D切換不清除紀錄。真實三輪結果與語意待確認事項見 [CONVERSATION](../docs/development/b-server/CONVERSATION.md)。
