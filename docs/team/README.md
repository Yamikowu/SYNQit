# 五天協作計畫：兩天各自完成，三天整合測試

[共同技術規則](TECH_RULES.md) · [整合驗收清單](INTEGRATION.md) · [Contract v2](../../contracts/README.md) · [文件總覽](../README.md)

## 人員與交付目標

**專案負責人是 B / Server。** A、C、D 在各自分支開發，前兩天交付可獨立執行、可測試的完整模組；Day 3–5 由 B 協調整合，原負責人持續修自己的模組。不是把四份未測試程式在最後交給 B 重寫。

共同主線：選曲風/難度/BPM/focus/可用鼓聲 → 真實 LLM 直接生成四小節練習鼓譜 → 程式驗證 → UI 顯示、播放，使用者以鍵盤跟練。固定四小節 4/4、kick/snare/hihat。JSON、難度及時序規則以 contracts 為唯一依據。

## 優先順序與「完整」定義

- **P0 必交**：曲風/難度/BPM/focus/可用鼓聲輸入、真實生成、有效/無效結果顯示、節奏格與音效播放、鍵盤跟練、可停止/重播、Verifier 確定性檢查、原始模型證據與至少兩個真實失敗分析、MCP/多代理設計、英文展示。
- **P1 有餘裕再接**：Python 評分 API、UI 演奏結果、MIDI 實體設備驗收。評分介面已定義，可各自準備，但不能阻擋 P0。
- **不在本輪**：任意歌名扒譜、音訊/YouTube 匯入、完整 MIDI 匯入、多樂器、落下式動畫、帳號/雲端同步、完整 MCP transport、AI 自選工具、多代理自動修正循環。

「自己的部分完成」指：能用共用 fixture 獨立執行、有實際實作與測試、有接入真實依賴的入口、沒有把 P0 留成 NotImplementedError、提供可照做的操作與交接紀錄。只有畫面圖、Prompt 文字、假成功或 README 不能算完成。

## 唯一任務入口

| 人員 | 詳細操作手冊（可直接交 AI） | 程式所有權 | 分支 |
| --- | --- | --- | --- |
| A / UI | [A 任務書](../development/a-ui/README.md) | src/practice/、必要前端入口 | codex/practice-ui |
| **B / 你** | [B 任務書](../development/b-server/README.md) | server/api/、data/、scoring/、後端入口與共用配置 | codex/server-data |
| C / Planner | [C 任務書](../development/c-planner/README.md) | server/planner/ | codex/planner |
| D / Verifier | [D 任務書](../development/d-verifier/README.md) | server/verifier/、evaluation/、失敗分析 | codex/verifier |

各角色詳細任務只在上表的文件更新；工作區 README 是模組索引與執行狀態。不要另造不一致的期限或資料契約。

## 開工前（B 協調，第一小時完成）

1. 把這份文件、Contract 和 Python 骨架提交並推到共同 main，告知起始 commit；所有人從同一版本開分支。不得假設別人能取得你未推送的修改。
2. A 確認 npm 環境，B/C/D 各自在自己的 clone 建 Python 3.12 .venv（不共用電腦上的虛擬環境）。
3. B 與 C 確認可用 LLM 供應商、模型、金鑰取得方式、費用上限及 timeout。沒有金鑰仍可寫解析/測試，但不能把 fixture 說成真實生成。
4. 先使用 contracts/examples/options-response.json 作選項、practice-request.json 作共同請求；三曲風/兩程度/三 focus 與規則依 Contract v2。移除舊來源資料與參數，兩天內不任意變更契約。
5. B 宣告本機後端目標 127.0.0.1:8000，A 以 Vite /api proxy 對接；前端網址以 Vite 終端為準。實際啟動入口完成前，不把這個目標當成現成服務。

## 五天安排

| 日期 | A | B（你） | C | D |
| --- | --- | --- | --- | --- |
| Day 1 | fixture 生成結果、節奏格與播放 | 選項載入、HTTP 基本入口、依賴協調 | 真實模型第一次生成、解析與紀錄 | Schema/語意驗證、fixture 測試；立即與 C 合作測模型 |
| Day 2 | UI 全流程可用 fixture 操作；完成真實 API adapter | 路由/錯誤/請求相容性與模組接線；P0 endpoint 可測 | 完整 async 生成函式、CLI、錯誤與測試 | 全規則驗證器、CLI、無修改輸入測試、評估紀錄初稿 |
| Day 3 | 接真實 API、修畫面和時間問題 | 協調合併、串 LLM + Verifier，完成第一條真實流程 | 修真實接線與生成問題 | 跑整合測試、追查差異、累積真實失敗 |
| Day 4 | 驗收播放/停止/鍵盤；P0 穩定才接評分 | 真實錯誤情境與 P1 取捨；整理 MCP 藍圖 | 依測試改善 Prompt，保留原版證據 | 至少兩個真實失敗分析、驗證結果與簡報素材 |
| Day 5 | 操作彩排、備援錄影 | 功能凍結、整體啟動檢查與架構問答 | 生成流程說明與模型問題問答 | 失敗診斷說明、結果檢查；全員英文 8 分鐘彩排 |

Day 2 結束必須提交 PR 與交接；Day 3 中段須串通一次真實 UI → Python → LLM → Verifier → UI。若落後，先砍 P1 與視覺裝飾，不取消真實模型證據與失敗分析。Day 5 不再加功能。

## 不互相等待的方式

- A：本機 fixture adapter 和 HTTP adapter 使用同一個介面；fixture 模式明顯標示，正式展示切回真實 API。
- B：路由測試可注入 fake Planner/Verifier，不在正式路由默默用 fixture 掩蓋未實作模組。
- C：直接用請求檔呼叫自己的 async 函式，不等 HTTP/UI。
- D：直接用有效/無效候選做驗證，不等 Planner；真實失敗測試可直接接 C 的函式，不等完整 UI。
- 真實模型失敗證據要保存「驗證前」候選；不為展示而繞過正式 UI 的驗證。

## Git 與衝突邊界

各自 clone/分支。每天至少一次同步 main；只合併自己能說明與測過的小 PR。工作未提交或未備份時，不直接切分支或合併。

A 管理 App.tsx、Phase2.tsx、前端全域樣式、package.json/lock、vite.config.ts、tsconfig.json。B 管理 Python requirements、mypy.ini、共用 contracts 與後端入口。C/D 的測試放自己模組 tests/，不全擠進 server/tests/test_contracts.py；B 管共享整合測試。跨組修改先交需求給負責人，不自行重寫別人的程式。

```sh
# 在乾淨的個人分支同步
 git fetch origin
 git merge origin/main

# 提交時明確選自己修改的檔案
 git add <自己的檔案>
 git commit -m "描述可驗收的成果"
 git push -u origin <自己的分支>
```

禁止金鑰/.env/.venv/錄製個資入版控，不任意 force push。契約修改須 B 協調四人，先合併契約再改各模組。

## 交接格式（每人 Day 2 必交，Day 3–5 持續更新）

使用 [交接模板](HANDOFF_TEMPLATE.md)，填入自己角色的 HANDOFF.md。PR 附：功能清單、改動檔案、啟動/測試命令與真實結果、fixture/真實模式切換、輸入輸出、環境變數名稱、未完成/阻塞、示範步驟。不要包含秘密值。

若缺金鑰/依賴/共用介面，立即回報具體缺項與負責人，同時完成不依賴它的工作；不停止在「等 B 整合」。

## 報告

A：問題與 KPI（1.5 分鐘）；C 主講、A 操作：System 1（2.5 分鐘）；D：兩個失敗案例（2 分鐘）；B：MCP/多代理藍圖（2 分鐘）。全員準備 3 分鐘問答。React 介面沿用是本次團隊方向，老師另建議 Python UI，B 應確認接受度；不得為此擅自重寫 A 的介面。
