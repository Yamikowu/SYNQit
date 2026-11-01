# B Server／整合交接

2026-11-01。目前完整功能／測試／待驗清單統一見 [STATUS](../STATUS.md)，本頁只維護B啟動、接線與交付。早期「待憑證／未合main／53 tests」等記錄保留在 [歷史索引](../../archive/integration/README.md)。

## 交付與來源

A #1 7e8c376、D #2 0db50ac、C #3 c5c6efe曾依序合入整合分支，原分支保留。遠端main已包含b030a0b，原三PR顯示Merged；不是仍等待整合PR。本次文件先在codex/docs-current-status整理，再依使用者明確授權直接同步main；後續工作沒有授權時仍走功能分支與PR。

現行文字流程為對話／上下文→chat-practice→一次C供應商呼叫→可選D→回覆與律動；舊固定條件生成主線、實驗端點、解讀端點保留。FastAPI app factory為server.api.app.create_app，唯一正常入口為python -m server。所有路由／版本／錯誤以 [Contract API](../../../contracts/API.md) 為準；/api/score尚未實作。

## 啟動

Node版本依.nvmrc，Python 3.12。在專案根目錄：

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements-dev.txt
# 僅第一次建立；已有.env時不要覆蓋
cp .env.example .env
# 只在本機填OPENROUTER_API_KEY，不貼聊天、不提交Git
python -m server
```

Windows用py -3.12建立，啟用.venv\Scripts\activate；繁中Windows實機驗收仍待做。另一個終端：

```sh
npm ci
npm run dev
```

使用Vite終端顯示的網址進入Practice；預設通常5173，5184只是先前驗收使用的埠。前端VITE_PRACTICE_MODE=http，PRACTICE_API_PROXY_TARGET=http://127.0.0.1:8000，均見.env.example。Vite只啟前端，後端另開；變更設定須重啟對應程序。建置部署需反向代理/api，不是只放dist就能呼叫模型。

## 設定與期限

程序環境優先於本機.env；金鑰只在後端。範例選openrouter／google/gemini-2.5-flash-lite，已真實驗收、會按量付費；未指定model時Python仍預設免費Xing，不能混為一談。詳見 [供應商設定](OPENROUTER.md)。

範例供應商期限90秒、B總期限130秒，均須正有限值。已核准的付費模型無自動HTTP重試、無跨模型fallback，限制輸入20000 UTF-8 bytes／輸出8192 tokens及單價；不是帳號累計預算上限。免費路徑保留既有限5xx重試；沒有候選自動修正。

## UI、驗證與證據

[多輪對話](CONVERSATION.md)保存訊息／每段候選及草稿，本機同origin恢復、不自動播放；近期上下文與選取譜面送給模型。D開關不清對話，未驗證舊譜不能因切開關就升格為通過。[直接對話API](CHAT_ENTRY.md)與舊固定條件入口的拒絕回應語意不同，遵守各自Contract。

[回應查閱](MODEL_RESPONSES.md)為只讀，不再呼叫模型。原文／預設／模型條件／候選／檢查結果分開保存；UUID唯一檔案、UTF-8、已知金鑰去敏。新原件預設不進Git，分享前逐筆審查；已有歷史原件不移除，見 [保存政策](../../../evaluation/records/README.md)。原始資料完整留本機不等於另一位組員已收到可重現證據。

證據保存失敗不能回假成功。socket／to_thread不能保證硬停止；總期限回504，後續保留late標記、不交付晚到成功。UI的AbortController與epoch拒絕過期回覆；取消不保證供應商免計費。

## 驗收與待確認

本次文件同步重跑：前端104／Python113、mypy36檔、42定義／28範例、型別同步與build通過。真實對話／D／播放狀態及多輪恢復見 [STATUS的證據索引](../STATUS.md#檢查與證據)；未重新付費呼叫模型或驗硬體。小鼓8→0的修改幅度仍待人工確認。

另一組員重現、聽感／曲風／學習成效、Windows與硬體／DAW實機、完整人工失焦矩陣、Demo錄影與英文彩排仍是待驗事項。[MCP／多代理](../../school/mcp/BLUEPRINT.md)僅設計；跟練／評分未新增。既有模擬工具保留，但不能當真實模型成功證據。
