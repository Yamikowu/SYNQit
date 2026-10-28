# B：曲風與練習選項設定

[完整 B 任務書](../../docs/development/b-server/README.md) · [OptionsResponse](../../contracts/examples/options-response.json)

本資料夾改放 style/difficulty/focus 選項、label/description、必要樂器與 Prompt 可用的風格參考。不是歌曲資料庫，不讀 MIDI，不需要 SongExcerpt。

B 提供 GET /api/practice-options。固定三曲風 rock/funk/hiphop、兩難度、三 focus；ID 與 Schema enums 一致，不重複漏項。先驗請求形狀與 focus/allowedInstruments 相容，無效組合回 400，不呼叫模型。

JSON 範例可作為初始設定，實際端點與載入邏輯尚未實作。所有組員共用 contracts/RULES.md，不在設定中另造相反的難度規則。
