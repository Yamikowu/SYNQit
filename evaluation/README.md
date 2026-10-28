# D：模型評估與失敗證據

> **本輪交付依據：[角色詳細任務書](../docs/development/d-verifier/README.md)。前兩天開發、後三天整合；B 是負責人。以下為模組參考，驗收優先級以角色任務書為準。**


> 必讀：[共同技術規則](../docs/team/TECH_RULES.md)。A 使用 TypeScript；B/C/D 使用 Python 3.12。各組遵守共同契約，不自行切換語言或另建執行環境。


## 先讀與開始開發

[總覽](../docs/README.md) · [團隊分工](../docs/team/README.md)

[Verifier 任務](../server/verifier/README.md) → [契約範例](../contracts/examples/README.md) → [測試資料](fixtures/README.md) → [真實紀錄](records/README.md) → [報告分析](../docs/school/verification/README.md)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


## 工作

評估腳本統一 Python 3.12，和 server 共用根目錄 .venv；型別從 contracts.models 匯入，不直接匯入 TypeScript。

建立測試案例清單，先寫需求、預期規則和判定方式，再跑真實 LLM。測試正常需求、未知/未允許樂器、越界時間、過密節奏、focus 必要拍點遺失、三曲風與程度/重點不同組合。

每次保留 caseId、requestId、contractVersion=2、完整 PracticeRequest、模型/Prompt 版本、執行日期、原始模型回應、解析結果、驗證結果、預期/實際差異及人工分析。去除金鑰、個資與敏感來源。紀錄放 records，固定案例放 fixtures。

至少取得兩個具體真實失敗案例；沒有失敗如實記為通過，擴充測試，不能杜撰模型紀錄。模型不可用時的固定範例可協助開發，但不得標示成真實模型結果。

## 邊界

- Verifier 程式放 server/verifier；這裡放評估資料與執行/分析腳本。
- 每位組員自行測自己的模組，D 不包辦全部測試。
- 區分原始候選失敗、驗證器是否攔截，以及使用者最終是否看到錯誤，避免把系統攔截成功當成生成成功。
- 分別報告生成有效率、驗證檢出情況與人工曲風/可練性評估，附分母與案例數，不填猜測數據。

最終將失敗分析整理至 docs/verification，供英文報告引用。
