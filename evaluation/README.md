# D：模型評估與失敗證據

## 先讀與開始開發

[總覽](../docs/README.md) · [團隊分工](../docs/team/README.md)

[Verifier 任務](../server/verifier/README.md) → [契約範例](../contracts/examples/README.md) → [測試資料](fixtures/README.md) → [真實紀錄](records/README.md) → [報告分析](../docs/school/verification/README.md)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


## 工作

建立測試案例清單，先寫需求、預期規則和判定方式，再跑真實 LLM。測試正常需求、未知樂器、越界時間、過密節奏、必要拍點遺失、矛盾指令與上下文限制。

每次保留 caseId、requestId、來源版本、輸入需求、模型/Prompt 版本、執行日期、原始模型回應、解析結果、驗證結果、預期/實際差異及人工分析。去除金鑰、個資與敏感來源。紀錄放 records，固定案例放 fixtures。

至少取得兩個具體真實失敗案例；沒有失敗如實記為通過，擴充測試，不能杜撰模型紀錄。模型不可用時的固定範例可協助開發，但不得標示成真實模型結果。

## 邊界

- Verifier 程式放 server/verifier；這裡放評估資料與執行/分析腳本。
- 每位組員自行測自己的模組，D 不包辦全部測試。
- 區分原始候選失敗、驗證器是否攔截，以及使用者最終是否看到錯誤，避免把系統攔截成功當成生成成功。
- 分別報告生成有效率、驗證檢出情況與人工音樂性評估，附分母與案例數，不填猜測數據。

最終將失敗分析整理至 docs/verification，供英文報告引用。
