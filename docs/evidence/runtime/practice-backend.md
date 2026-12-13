# 實作二後端驗收紀錄

日期：2026-12-13（Asia/Taipei）。範圍為本輪未提交工作樹的後端、共用契約、真實 MCP transport 與離線模型替身；前端 Pad／MIDI 整合、實體設備與新的真實模型呼叫未執行。

## 自動檢查

| 檢查 | 實際結果 |
| --- | --- |
| `python -m unittest discover -s server -t .` | 149 tests 通過；包含原有 113 項與新增 36 項 |
| `python -m mypy` | 47 個來源檔通過 |
| `python scripts/generate-contract-types.py --check` | 型別同步 |
| `npm run contracts:check` | 55 definitions、35 fixtures 通過 |
| `npm test` | 15 個檔案、104 tests 通過 |
| `npm run build` | TypeScript／Vite 通過 |
| `git diff --check` | 通過 |
| 真實 uvicorn HTTP／重啟 | 隔離暫存 SQLite：評分 47 命中，相同 header 重送回同一結果，只有一筆歷程；停止並重新啟動後仍可讀取 |

後端新增測試包含：空／亂序打擊、時間窗端點、greedy 等距及非全域最佳配對、原索引、重送衝突與交易、歷程 20 筆及同時間排序、建議成功保存與重用、一次修正、偽造引用、Verifier 錯誤批准時的 Host 拒絕、供應商／MCP／儲存故障、並行請求合併、連線取消、逾時晚到原文、金鑰去敏及真正 MCP 跨程序能力。

## 三案例重跑

執行 `python -m evaluation.verify_practice`。此指令不連外部模型，會建立新的本機紀錄目錄，保存基線 Git revision、工作樹修改標記、來源、工具輸入／結果與兩角色完整查證流程。

| 案例 | 來源與實際結果 |
| --- | --- |
| V1-01 | 既有 baseline 原件，MCP `validate_practice` 回 `SCHEMA_INVALID`，首個 path 為 `/pattern/events/0/velocity` |
| V1-02 | 歷史 baseline 原件先被 Schema 拒絕；既有 strict 對照通過。人工 `invalid-focus.json` 回 `FOCUS_REQUIREMENT_MISSING`，path 為 `/pattern/events` |
| V1-03 修正成功 | 準時打擊的 MCP 證據 lateCount=0，注入提案引用 4；Verifier 與 Host 拒絕，修正為 repeat／80 BPM／hitCount=48 後回 200 |
| V1-03 持續錯誤 | 相同條件下兩輪仍引用 lateCount=4，回 422 `VALIDATION_FAILED`，錯誤指向 `/evidence/0/value`；評分仍保留，advice 為 null |

本次本機原件位於 `evaluation/records/system2-f4baef82e55f442295fb565513ab1fbf/`。該目錄及 SQLite 依紀錄政策留在本機、不隨 Git 分享；其他組員須自行執行上述指令取得新原件。歷史 V1-01／V1-02 來源未改寫。V1-03 仍是「受控重現／待真實模型案例」，不能列成新的真實模型幻覺觀測。

## 對接限制

本輪提供 HTTP 後端、Schema 產生的 TS／Python 型別及人工 fixtures。Practice 的跟打／匯入／結果介面由實作一接線，完整 UI＋實體 Pad 流程須再由驗證者重測。並行建議合併以目前單 Host／單 worker 啟動方式為範圍。
