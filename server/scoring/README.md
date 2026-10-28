# B 子工作區：演奏評分（加分）

[任務書](../../docs/development/b-server/README.md) · [共同分級](../../docs/team/SCOPE.md) · [評分規則唯一來源](../../contracts/RULES.md) · [API](../../contracts/API.md)

## 期中必做

本模組沒有必須新增的評分業務實作。保留現有 score_performance 介面、型別/範例及骨架，明確標示狀態；不以未完成評分擋住生成與播放展示。

## 期中加分

實作 Python 確定性評分、配對測試與 API，供 A 跟練後查分。完全遵守既有 RULES，不另訂時間窗/演算法；評分評人的演奏，與候選譜檢查分開。

## 未來／期末

個人化弱點分析與持續調整、評分 MCP 工具與代理協作設計。期中可在藍圖引用，不能把 stub 說成已有服務。

目前 service.py 仍拋 NotImplementedError。前兩天先做 B 主線，後三天必做穩定才考慮接本模組；不刪除、不退回已存在功能。
