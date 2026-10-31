# B 子工作區：曲風與練習設定

[任務書](../../docs/development/b-server/README.md) · [共同分級](../../docs/team/SCOPE.md) · [Contract 選項範例](../../contracts/examples/options-response.json)

## 期中必做

受控選項設定、依既有 OptionsResponse 提供清單、請求條件相容性支援。所有 ID/數值/必要樂器定義只引用 contracts，不在此重寫規則。

## 期中加分

設定與診斷管理的便利工具，不改現有契約格式。

## 未來／期末

更多曲風/樂器/來源與 MCP 設定讀取工具；期中說明設計即可，不先做 MIDI/歌曲匯入。

2026-10-31：`options.get_practice_options()` 將既有 options 範例作受控固定設定，檢查 Schema、ID 唯一、enum 完整與必要樂器對應後提供 API。這是選項資料，不是人工生成結果；真實生成仍呼叫 C。
