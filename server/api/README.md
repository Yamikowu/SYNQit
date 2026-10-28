# B：Python API 與流程

[完整 B 任務書](../../docs/development/b-server/README.md) · [API 契約](../../contracts/API.md)

P0：GET /api/practice-options、POST /api/generate-practice。檢查 request 與 focus/鼓聲相容 → await generate_practice(request) → validate_practice(request, candidate) → 回傳成功或錯誤。不再接歌曲 ID、來源版本或 MIDI 上傳。

P1：POST /api/score。B 負責唯一 Python HTTP 入口、requestId、timeout、錯誤映射與依賴注入；C/D 不另開服務。測試可明確注入替身，正式路由不可假成功。當前只有骨架，尚無可啟動 HTTP。
