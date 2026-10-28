# D：Python Verifier

[完整任務、兩天清單與 AI 指令](../../docs/development/d-verifier/README.md) · [規則](../../contracts/RULES.md) · [評估](../../evaluation/README.md)

實作 validate_practice(request, candidate)，不再有 source 參數。先用 contracts.validation 驗 PlannerCandidate Schema，再查 BPM、排序、重複、難度格線、同拍上限、request 鼓聲子集合與 focus 必要拍點。輸入不可修改，不自動補譜，不呼叫 LLM。

錯誤 code/path/message 依 Contract v2，結果過/不過只代表明確規則。Rock/Funk/Hip-hop 的音樂適切性需另外人工評估，不能靠 style 字串假裝證明。真實失敗分析放 docs/school/verification，原始結果放 evaluation/records。

目前 service.py 尚未實作業務規則。期中確定性檢查器不等同完整 Verifier Agent。詳細驗收以任務書為準。
