# 五天分工：前兩天開發，後三天整合測試

[範圍與老師要求](SCOPE.md) · [技術規則](TECH_RULES.md) · [整合清單](INTEGRATION.md) · [Contract](../../contracts/README.md)

## 先讀與決策依據

所有人先讀 SCOPE → TECH_RULES → 自己的任務書與相關 Contract，再開始開發。**分級只以 SCOPE 為準，資料/數值只以 contracts 為準，技術環境只以 TECH_RULES 為準。** 任務書細化各自交付，不另訂共用規則。

期中主線：使用者選曲風、程度、BPM、重點與鼓聲 → 真實 LLM 生成四小節譜 → 確定性檢查 → UI 顯示與播放。跟練/評分為加分，完整 Agent/MCP 執行為未來；後兩者的現有骨架/設計保留。兩個真實失敗與改造藍圖是本期必交。

## 人員與目前狀態

B 是專案負責人（你）。各人修自己的模組，B 協調而非包辦重寫。檢查時現有 Layout/Bind/Play 與 Contract 已存在；生成/驗證/評分 service.py 是 NotImplementedError 骨架，HTTP 與 Practice 尚未完成。這次只整理文件，不將規劃寫成已實作。

| 人員 | 期中定位 | 任務書 | 程式範圍 / 分支 |
| --- | --- | --- | --- |
| A | UI 與播放 | [A](../development/a-ui/README.md) | src/practice/、前端入口；codex/practice-ui |
| B（你） | Server、API、設定/工具、流程串接 | [B](../development/b-server/README.md) | server/api/、data/、scoring/、入口；codex/server-data |
| C | LLM、Prompt、生成與解析；未來 Planner Agent | [C](../development/c-planner/README.md) | server/planner/；codex/planner |
| D | 測試、失敗診斷、Verification Log；未來 Verifier Agent | [D](../development/d-verifier/README.md) | server/verifier/、evaluation/、報告分析；codex/verifier |

## 開工第一小時（B 協調）

1. 把文件/契約/骨架推至共同 main，告知 commit，各人從同版本開分支；不假設別人有本機未提交修改。
2. 依 TECH_RULES 建環境；B/C 確認一家 LLM、金鑰取得方式、模型、費用/timeout。缺金鑰先做離線工作，但不能把 fixture 當真實生成。
3. 共用 contracts/examples 的 options-response、practice-request、planner-candidate、generation-success/failure；不改欄位，不新增歌曲來源依賴。
4. B/A 約定本機後端目標 127.0.0.1:8000 和 /api proxy；實際服務未完成前明確說是目標，非現成命令。
5. B/D 確認 KPI、測試證據與老師 Python UI 指引差異的處理，見 SCOPE。

## 前兩天交付、後三天接線

| 日期 | A | B | C | D |
| --- | --- | --- | --- | --- |
| Day 1 | fixture 表單、譜顯示、音效播放 | 選項/生成入口、共用依賴與接線方式 | 真實 LLM 第一次呼叫、Prompt/解析 | 測試計畫、Contract 基線、與 C 開始真實案例 |
| Day 2 | 顯示/播放/停止/重播與 HTTP adapter；交接 | API/錯誤/基本工具可測，串接 C/D 介面；交接 | 可直接呼叫的生成函式、必要錯誤測試/原始證據；交接 | 契約內確定性工具與測試、案例初稿/紀錄；交接 |
| Day 3 | 接真實 API、修前端 | 合併小 PR、協調第一條真實流程 | 修模型/解析接線 | 追蹤端到端錯誤，驗證保存的案例 |
| Day 4 | 必做穩定後再評估跟練等加分 | 決定加分取捨、修核心錯誤、MCP 工具藍圖 | 依實測改善 Prompt，保留前版 | 完成至少兩個真實失敗分析與未來驗證設計 |
| Day 5 | 展示/備援錄影 | 功能凍結、啟動檢查、架構問答 | 生成流程說明 | 失敗診斷與 Log；全員英文彩排 |

Day 2 交的是獨立可用的必做模組，不要求每人完成全部未來設計的程式。Day 3 中段應接通真實 UI→Python→LLM→檢查→UI；若落後，停止加分工作，保住主線與證據。未來/加分 stub 可保留，不以全專案沒有 NotImplementedError 當作期中門檻。

A 用標示清楚的 fixture adapter 開發；B 路由測試可明確注入替身；C 直接用 request 呼叫；D 可先測 fixture、同時與 C 跑真實模型，不等完整 UI。正式流程不默默 fallback 假成功。

## Git 與交接

各自 clone/branch，乾淨工作目錄再 fetch/merge main，每天小量 PR。A 管 App.tsx、Phase2.tsx、前端全域樣式、npm/lock/Vite/前端 tsconfig。B 管 Python 依賴/mypy、共用 contracts、服務入口。C/D 測試放自己模組，B 管共享整合測試。不要擅改別人模組或全域配置；契約需求先列原因/影響交 B 協調，不改格式來逃避測試。

Day 2 依 [交接模板](HANDOFF_TEMPLATE.md) 寫各角色 HANDOFF.md，附 commit/PR、真實執行命令、測試、fixture/真實模式、未完成項目與分級。Day 3–5 持續由原作者修正；沒執行的測試寫未執行，不只引用 AI 說完成。

## 展示分工

| 主責 | 英文段落 | 時間 |
| --- | --- | --- |
| A，B 協助 KPI | 領域/使用者/痛點/KPI | 1.5 分鐘 |
| C 主講、A 操作 | 真實生成與 UI 播放流程 | 2.5 分鐘 |
| D | 兩個真實失敗、Log 與診斷 | 2 分鐘 |
| B，C/D 協助設計 | MCP/多代理改造藍圖 | 2 分鐘 |

另準備 3 分鐘問答。格式檢查不標為 Verifier Agent，規劃不標為實作，KPI 目標不當測得結果。原始簡報對照與 React 差異只在 SCOPE 維護。
