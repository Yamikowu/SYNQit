# D 複習筆記：確定性檢查工具 validate_practice

> 期中歷史筆記。現行程式與證據入口見 [驗證模組](../README.md)。
> 給自己做期中報告和問答時複習用。最後更新：2026-10-29
> 相關檔案：[service.py](../service.py)、[測試](../tests/test_service.py)、[規則 RULES.md](../../../contracts/RULES.md)、[進度報告](progress-report.md)

---

## 1. 我的角色：一句話說清楚

> **AI 生成的鼓譜不一定守規矩，我寫一個不靠 AI 的程式去檢查它，再用真實 AI 的失敗案例證明「單靠 LLM 不夠」。**

英文版（報告可用）：
> *An LLM does not reliably follow hard constraints. I built a deterministic validator that checks every generated pattern, and I use real model failures to show why a plain LLM call is not enough.*

### 定位：它是「工具」，不是「Agent」

| | 期中的我（System 1） | 未來的 Verifier Agent |
| --- | --- | --- |
| 本質 | 固定規則的 Python 函式 | 會自己決定用哪些工具稽核的代理 |
| 會不會呼叫 LLM | 不會 | 可能會（輔助診斷） |
| 發現錯誤後 | 回報錯誤，由使用者手動重試 | 回饋給 Planner Agent 自動修正 |
| 期中要求 | **實作** | **只交設計藍圖** |

**報告時千萬不要把現在的工具叫成 Verifier Agent**，團隊文件反覆強調這點。

---

## 2. 我在系統流程中的位置

```
使用者在 UI 選條件 (A)
   │  PracticeRequest
   ▼
B 的 API：先檢查 request（例如 focus 需要的鼓有沒有被允許）
   │
   ▼
C 的 generate_practice：呼叫 LLM，產生候選鼓譜 candidate
   │
   ▼
D 的 validate_practice(request, candidate)   ← 我在這裡
   │
   ├─ passed=True  → B 回傳成功 → A 顯示並播放
   └─ passed=False → B 回傳 422 VALIDATION_FAILED → A 顯示錯誤，使用者手動重試
```

**為什麼需要我？** 沒有這一關，AI 生成的錯誤鼓譜（例如節拍數錯、用了不允許的鼓）會直接播給使用者。

---

## 3. 先看懂資料

### 3.1 request：使用者的要求

```json
{
  "version": 2,
  "clientRequestId": "client-demo-001",
  "style": "rock",                 // rock / funk / hiphop
  "difficulty": "beginner",        // beginner / standard
  "targetBpm": 80,                 // 40–200 的整數
  "focus": "steady_backbeat",      // 練習重點，三選一
  "allowedInstruments": ["kick", "snare", "hihat"]   // 可用的鼓
}
```

### 3.2 candidate：AI 生成的候選譜

```json
{
  "pattern": {
    "version": 1, "bpm": 80, "timeSignature": [4, 4], "bars": 4,
    "events": [
      {"beat": 0.0, "instrumentId": "kick",  "velocity": 90},
      {"beat": 0.0, "instrumentId": "hihat", "velocity": 90},
      {"beat": 0.5, "instrumentId": "hihat", "velocity": 90},
      ...
    ]
  },
  "explanation": "給使用者看的說明"
}
```

每個 event 代表「在第幾拍敲哪個鼓、多大力」。

### 3.3 beat 的算法（很重要）

一份譜有 **4 小節 × 每小節 4 拍 = 16 拍**，beat 從 **0** 開始算：

```
           第 1 小節                        第 2 小節
beat:   0    0.5   1    1.5   2    2.5   3    3.5  │ 4    4.5  ...
口語:   1    &     2    &     3    &     4    &    │ 1    &
格數:   0    2     4    6     8    10    12   14   │ 16   18
        ↑正拍  ↑反拍
```

- 每小節的起點 base = 0、4、8、12
- 「第 2 拍」= base + 1；「第 4 拍」= base + 3
- 「反拍（&）」= base + 0.5、1.5、2.5、3.5
- 「格數」= beat × 4，是我程式內部用的單位（見 5.3）

### 3.4 鼓的名詞

| 英文 | 中文 | 角色 |
| --- | --- | --- |
| kick | 大鼓 | 低音，通常在第 1、3 拍 |
| snare | 小鼓 | 通常在第 2、4 拍，也就是 backbeat |
| hihat | 腳踏鈸 | 打節奏細分，例如八分音符 |

---

## 4. 規則逐條解說

規則來源是 [contracts/RULES.md](../../../contracts/RULES.md)。每一條都對應程式中的一個函式和至少一個測試。

### 4.1 結構規則：SCHEMA_INVALID

由 `contracts/schema.json` 定義，我直接呼叫現成的 `validate_contract` 檢查。包括：
- 欄位要齊全，不能有多餘欄位
- beat 在 [0, 16) 之間，而且是 0.25 的倍數
- 樂器只能是 kick、snare、hihat（`crash` 就不行）
- velocity 是 1–127 的整數（`true` 不算整數）
- events 有 1–192 筆
- 不能有 NaN、Infinity

**結構錯了就立刻停止**，只回報一個錯誤，因為後面的檢查需要讀取結構正確的資料。

### 4.2 語意規則（結構正確後才檢查，錯誤全部收集）

| 代碼 | 規則 | 例子 | 程式函式 |
| --- | --- | --- | --- |
| `BPM_MISMATCH` | `pattern.bpm` 必須等於 `request.targetBpm` | 要求 80，AI 寫 120 | `_check_bpm` |
| `EVENTS_NOT_SORTED` | 依 beat 由小到大；同一拍依 kick → snare → hihat | 先列完所有 hihat 才列 snare | `_check_order_and_duplicates` |
| `DUPLICATE_EVENT` | 同一拍、同一個鼓不能出現兩次 | beat 0 有兩個 kick | `_check_order_and_duplicates` |
| `OFF_DIFFICULTY_GRID` | beginner 只能在 0.5 的倍數；standard 可到 0.25 | beginner 出現 beat 0.25（16 分音符） | `_check_difficulty_grid` |
| `TOO_MANY_SIMULTANEOUS` | 同一拍的不同鼓：beginner 最多 2 種、standard 最多 3 種 | beginner 在 beat 0 同時打三種鼓 | `_check_simultaneous` |
| `INSTRUMENT_NOT_ALLOWED` | 只能用 `allowedInstruments` 裡的鼓 | 只允許 snare，AI 卻加了 kick | `_check_allowed_instruments` |
| `FOCUS_REQUIREMENT_MISSING` | **每個小節**都要達成練習重點 | 第 4 小節做了 fill，漏掉 snare | `_check_focus` |

### 4.3 練習重點（focus）的細節

| focus | 必要的鼓 | 每小節要求 | 判斷方式 |
| --- | --- | --- | --- |
| `steady_backbeat` | snare | 第 2、4 拍（base+1、base+3）**都要有** | 全部 |
| `kick_coordination` | kick | 第 1、3 拍（base+0、base+2）**都要有** | 全部 |
| `offbeat_hihat` | hihat | 四個反拍中**至少一個**有 | 任一 |

注意：
- 達成 focus 之外，譜上還可以有其他事件。
- 「request 允許的鼓是否包含 focus 需要的鼓」由 **B** 在呼叫 AI 前檢查，不是我的工作。

---

## 5. 程式導讀：service.py

### 5.1 主函式的流程

```python
def validate_practice(request, candidate):
    # 0. request 不合法 → 拋 ValueError（呼叫端的錯）
    # A. candidate 結構檢查 → 失敗就回 1 個 SCHEMA_INVALID，結束
    # B. 六項語意檢查，錯誤全部收集
    # C. 去重 + 排序 → 決定 passed
```

### 5.2 檔案結構

```
檔案最上方   規則常數（GRID_STEPS、MAX_SIMULTANEOUS、FOCUS_RULES……）
            ↓ 全部對應 RULES.md，規則改了只要改這裡
主函式       validate_practice
各項規則     _check_bpm、_check_order_and_duplicates、_check_difficulty_grid、
            _check_simultaneous、_check_allowed_instruments、_check_focus
小工具       _to_step、_describe、_instruments_by_step、_issue、_json_pointer、_dedupe_and_sort
```

### 5.3 關鍵技巧：用整數「格」取代小數拍點

```python
def _to_step(beat): return round(beat * 4)   # beat 1.5 → 6 格
```

**為什麼？** 電腦用二進位存小數，有些數字算起來會有誤差，例如 `0.1 + 0.2 == 0.3` 在 Python 中是 `False`。轉成整數之後：
- beginner 格線檢查變成「格數 % 2 == 0」
- 拍點比較變成整數比較，不會因為誤差而出錯

### 5.4 關鍵技巧：FOCUS_RULES 用一個設定表涵蓋三種重點

```python
FOCUS_RULES = {
    "steady_backbeat":   ("snare", (1, 3), True),
    "kick_coordination": ("kick",  (0, 2), True),
    "offbeat_hihat":     ("hihat", (0.5, 1.5, 2.5, 3.5), False),
}
```

`_check_focus` 對每個小節算出要檢查的格數，再找出缺少的位置：
- `True`（全部）：只要缺一個就失敗
- `False`（任一）：全部都缺才失敗

這樣不用為三種 focus 各寫一段程式；未來新增 focus 時，也只要多加一行設定。

### 5.5 排序檢查怎麼寫

每一筆和**前一筆**比較 `(格數, 樂器順序)`：
- 比前一筆**小** → `EVENTS_NOT_SORTED`
- 和前一筆**完全相等** → 這是重複，交給 `DUPLICATE_EVENT`，不重複報成順序錯

Python 的 tuple 比較會先比第一個值，相同才比第二個，正好符合「先比 beat、同拍再比樂器」。

### 5.6 輸出格式

```json
{
  "passed": false,
  "errors": [
    {
      "code": "FOCUS_REQUIREMENT_MISSING",
      "path": "/pattern/events",
      "message": "未達成練習重點 steady_backbeat。第 3 小節缺少 snare：beat 9（第 3 小節第 2 拍）"
    }
  ]
}
```

- **code**：給程式判斷用，固定是那 8 種之一
- **path**：JSON Pointer，指出問題在候選譜的哪個位置，例如 `/pattern/events/2/beat` 代表第 2 筆事件的 beat（從 0 算）
- **message**：給人看的說明，程式不會解析它。`_describe()` 會同時寫出 beat 和「第幾小節第幾拍」
- **passed 為 True 若且唯若 errors 是空的**，這是契約規定

### 5.7 其他保護措施

| 措施 | 做法 | 為什麼 |
| --- | --- | --- |
| 不修改輸入 | 只讀取資料，不排序、不補資料 | B 要把原始候選存進評估紀錄，不能被改動 |
| 不會崩潰 | 先做結構檢查，任何怪東西都會在這關變成 `SCHEMA_INVALID` | 真實 AI 什麼都可能回傳 |
| 訊息截斷 | 超過 2000 字就截斷 | Schema 規定 message 最多 2000 字 |
| 結果固定 | 依 (code, path) 去重、排序 | 同樣輸入一定得到同樣輸出，才能重現和比對 |

---

## 6. 測試

### 6.1 怎麼跑

```powershell
.venv\Scripts\Activate.ps1
python -m unittest discover -s server/verifier -t . -v   # 我的 24 個測試
python -m unittest discover -s server/tests -t . -v      # B 的 6 個共用測試
python -m mypy                                           # 型別檢查（strict 模式）
```

只跑某一類：`python -m unittest server.verifier.tests.test_service.FocusTests -v`

### 6.2 測試分類

| 類別 | 證明什麼 |
| --- | --- |
| `FixtureTests` | 共用範例：有效的要通過，無效的**只**回預期代碼；結構錯誤的 path 正確 |
| `BpmTests` | bpm 不符會被抓；邊界 40、200 正常 |
| `OrderAndDuplicateTests` | 兩種排序錯誤；重複指向後一筆，且不會同時被誤判成順序錯 |
| `DifficultyTests` | 同一份譜在 beginner 被擋、在 standard 通過（格線和同拍數各一組） |
| `InstrumentTests` | 每個違規事件都被列出；只用允許的鼓時通過 |
| `FocusTests` | 只錯一個小節也抓得到；「全部」和「任一」的差別 |
| `MultipleErrorTests` | 多種錯誤一起出現時全部列出、排序、不重複 |
| `RobustnessTests` | 12 種怪輸入不崩潰、訊息截斷、不修改輸入、結果固定、request 錯誤時拋例外 |

另外，每個測試都會額外確認**輸出本身符合 `ValidationResult` Schema**。

### 6.3 設計測試的技巧：「剛好過」和「剛好不過」

好的測試會測邊界，例如：
- 同一份譜加一個 beat 0.25 → beginner 要失敗、standard 要通過
- 同一拍三種鼓 → beginner 要失敗、standard 要通過

只測「明顯錯誤」的話，規則數字寫錯（例如上限寫成 3）可能抓不到。

### 6.4 變異測試：怎麼證明測試本身有用

**做法**：故意把程式裡的規則改錯，看測試會不會失敗。如果改錯了測試還是全部通過，代表測試有漏洞。

| 故意改錯 | 結果 |
| --- | --- |
| beginner 同拍上限 2 → 3 | ✅ 1 個測試失敗 |
| beginner 格線 0.5 → 0.25 | ✅ 2 個失敗 |
| backbeat 只檢查第 2 拍 | ✅ 1 個失敗 |
| offbeat 從「任一」改「全部」 | ✅ 1 個失敗 |
| 同拍順序改成 kick/hihat/snare | ✅ 22 個失敗 |

英文叫 **mutation testing**，報告被問「你怎麼知道你的檢查是對的」時可以用。

### 6.5 測試證明了什麼、沒證明什麼

- ✅ 工具正確實作了 RULES.md 的硬規則
- ✅ 工具的輸出格式符合契約，B 可以直接使用
- ❌ **沒有**證明真實 AI 會犯哪些錯，因為測試資料都是人工做的
- ❌ **沒有**證明譜好不好聽、像不像 rock

---

## 7. 設計決定與理由

| 決定 | 理由 |
| --- | --- |
| 結構錯誤只回第一個就停 | RULES 規定；結構錯時繼續讀資料可能崩潰 |
| 語意錯誤全部收集 | 一次看到所有問題，方便除錯和寫失敗分析 |
| 同類的 focus 和同拍錯誤合併成一則 | RULES 要求依 (code, path) 去重，這兩類的 path 固定，合併後資訊仍保留在 message |
| request 不合法時拋 `ValueError` | 那是 B 該先擋下的錯，不應偽裝成 AI 的錯 |
| path 用字串排序 | 照 RULES 字面，結果固定 |
| 規則數值集中在檔案最上方 | 規則改變時只改一處，也方便對照 RULES.md |

前四項已寫在[進度報告](progress-report.md)中，請 B 確認。

---

## 8. 環境設定紀錄（遇過的坑）

| 問題 | 原因 | 解法 |
| --- | --- | --- |
| `py` 指令找不到 | `py` 只有從 python.org 安裝 Python 才有；我的 Python 來自 Miniconda 和 Microsoft Store | 用 conda 建 `py312` 環境，借它的 Python 3.12 建立 `.venv` |
| 終端機一打開就是 `(base)` | 安裝 Miniconda 時 `conda init` 改了 PowerShell 啟動檔 | 不影響專案；想關掉可用 `conda config --set auto_activate_base false` |
| 讀 JSON 出現 `cp950` 錯誤 | 程式沒指定編碼，Windows 繁中預設 Big5，但檔案是 UTF-8 | 設定使用者環境變數 `PYTHONUTF8=1`；已請 B 在程式裡加 `encoding="utf-8"` |

確認 `.venv` 有啟用：`python -c "import sys; print(sys.executable)"` 應該顯示 `...\SYNQit\.venv\Scripts\python.exe`。

**為什麼用 venv 不用 conda？** 團隊規則（TECH_RULES）指定每人在專案根目錄建 `.venv`，大家用相同的 Python 版本和套件清單，減少「我的電腦可以跑、你的不行」。每個人的 `.venv` 是各自電腦上的資料夾，不會上傳到 Git。

---

## 9. 報告可能被問的問題

**Q1：為什麼不讓 LLM 自己檢查自己的輸出？**
LLM 的輸出不固定，可能「說」自己符合規則但實際沒有。確定性程式每次結果相同、可以重現、不花 API 費用，而且能精確指出錯在哪一筆。
> *An LLM can claim it followed the rules when it didn't. A deterministic validator is reproducible, free to run, and points to the exact event that is wrong.*

**Q2：通過你的檢查，就代表這份譜很好嗎？**
不是。工具只檢查硬規則（速度、格線、樂器、練習重點等），**不判斷曲風是否正確或好不好聽**，那部分要人工評估，而且要記錄評估人和理由。
> *Passing means the hard constraints are satisfied. It does not prove musical quality or genre accuracy; that is evaluated by humans.*

**Q3：這是 Verifier Agent 嗎？**
不是。它是固定規則的函式，不會自己決定要用什麼工具，也不會回饋給 Planner 自動修正。Verifier Agent 是期末的設計目標，期中只交藍圖。
> *No. It is a deterministic tool. A Verifier Agent that chooses audit tools and sends feedback to a Planner Agent is our future design.*

**Q4：你怎麼確定你的檢查程式本身是對的？**
三層保證：(1) 24 個單元測試，包括邊界情況；(2) 變異測試，故意改錯 5 條規則，測試每次都會失敗；(3) 每個輸出都會被驗證是否符合契約 Schema。

**Q5：為什麼結構錯就停，不繼續檢查？**
結構錯代表資料形狀不對，例如 beat 是字串，繼續讀取可能讓程式崩潰或得到錯誤結論。契約也規定 Schema 失敗時不再遍歷未知物件。

**Q6：檢查失敗之後，系統會怎麼做？**
期中：B 回傳 422，UI 顯示錯誤，使用者手動重試，**錯誤的譜不會被播放**。未來：Verifier Agent 把錯誤回饋給 Planner Agent 自動修正，並設定重試次數上限和人工介入時機。

**Q7：人工測試資料和真實失敗有什麼不同？**
人工資料是我們故意做錯的，只能證明工具會抓這種錯。真實失敗是 AI 實際犯的錯，才能說明 LLM 的不足。報告中這兩者要分開，不能拿人工資料冒充模型失敗。

**Q8：為什麼要把 beat 轉成整數格？**
避免浮點數誤差。規則都是 0.25 的倍數，乘以 4 之後就是整數，比較和取餘數都精確。

**Q9：網路錯誤或 API 逾時算模型失敗嗎？**
不算，除非另外說明。模型失敗指的是模型回傳了內容，但內容違反限制、邏輯錯誤或和說明不符。

---

## 10. 英文用語表

| 中文 | English |
| --- | --- |
| 確定性檢查工具 | deterministic validator |
| 結構檢查 | schema validation |
| 語意檢查 | semantic validation |
| 硬規則／限制 | hard constraints |
| 違反限制 | constraint violation |
| 候選譜 | candidate pattern |
| 練習重點 | practice focus |
| 正拍／反拍 | downbeat / offbeat |
| 第 2、4 拍的小鼓 | backbeat |
| 16 分音符 | sixteenth note |
| 格線 | grid |
| 單元測試 | unit test |
| 變異測試 | mutation testing |
| 邊界情況 | edge case / boundary case |
| 可重現 | reproducible |
| 幻覺 | hallucination |
| 失敗診斷 | failure diagnosis |
| 驗證紀錄 | verification log |
| 人工評估 | human evaluation |
| 自動修正迴圈 | self-correction loop |

---

## 11. 進度與下一步

- [x] 環境：Python 3.12 + `.venv` + `PYTHONUTF8=1`
- [x] 步驟 1：`validate_practice` 實作
- [x] 步驟 2：單元測試 24 個 + 變異測試
- [ ] commit、push 到 `Gua`，通知 B 看[進度報告](progress-report.md)
- [ ] 步驟 3：測試計畫 `evaluation/TEST_PLAN.md`
- [ ] 步驟 5：問 C：原始回應怎麼取得、模型與 promptVersion、金鑰環境變數名稱、何時可呼叫
- [ ] 步驟 6–7：跑真實模型，存 `evaluation/records/`，**找出至少 2 個真實失敗**
- [ ] 步驟 8：Verification Log＋失敗分析＋英文段落（`docs/school/verification/`）
- [ ] 步驟 9：和 B 寫 MCP 藍圖（`docs/school/mcp/`）
- [ ] 步驟 10：`docs/team/README.md`、PR

**容易逼出 AI 失敗的測試條件**（第二階段用）：
- 只允許 snare → AI 習慣性加 kick、hihat
- beginner + hiphop／funk → AI 愛用 16 分音符
- 奇怪的 BPM（例如 137）→ AI 可能寫成整數 140 或 120
- 4 個小節都要達成 focus → AI 常在最後一小節做 fill
- AI 的 explanation 和實際譜不一致 → 需要人工判斷
