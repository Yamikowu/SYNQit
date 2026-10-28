# B / D：System 2 MCP 與多代理藍圖

[學校報告導覽](../README.md) · [API 契約](../../../contracts/API.md) · [驗證規則](../../../contracts/RULES.md) · [失敗分析](../verification/README.md)


期中主要交付設計，本目錄不代表已有 MCP Client/Server。B 主筆 tools-and-server.md，D 主筆 verifier-agent.md，避免兩人同改一份大文件。

B：說明 AI Host / MCP Client / MCP Server 邊界，規劃 get_practice_options（曲風/難度/focus）、analyze_pattern、validate_practice、score_performance 等工具的輸入、輸出、錯誤及設定來源。一般 API 不能直接宣稱是 MCP。瀏覽器現有資料須經明確橋接，Server 無法直接讀瀏覽器 localStorage/IndexedDB。

D：說明 Verifier Agent 如何使用確定性工具，檢查候選譜並回傳 Planner 修正；由 Server 協調、設重試上限，失敗時不播放。區分程式規則、模型判斷與人工音樂性評估。

共同提供一張未來流程圖，將每個工具對應真實失敗案例，標示已完成/計畫中，準備英文 2 分鐘架構介紹及問答。

本輪沒有歌曲來源或 MIDI parser。工具計畫應對應三曲風/兩程度/三重點的限制、樂器子集合和生成錯誤；硬規則通過與人工曲風評估分開。
