# D 進度報告：確定性檢查工具

> 期中歷史交接。現行程式與證據入口見 [驗證模組](../README.md)。
> 給 B（負責人）。D／分支 `Gua`／基於 main `814906d`／2026-10-29
> 這不是正式 HANDOFF.md，正式交接等真實模型證據完成後再寫。

## 摘要

- ✅ **`validate_practice(request, candidate)` 已實作**，24 個單元測試、共用契約測試、mypy 全部通過。
- ⚠️ **有 4 個規則沒寫清楚的設計決定需要 B 確認**（見下方）。
- ⚠️ **發現 Windows 編碼問題**：共用程式在繁中 Windows 上會讀檔失敗，需要 B 修正。
- ⏳ **期中最關鍵的「至少 2 個真實模型失敗」還沒開始**，要等 C 能提供真實輸出。

## 一、已完成

| 項目 | 位置 | 狀態 |
| --- | --- | --- |
| 確定性檢查工具 | [service.py](../service.py) | ✅ 完成，涵蓋 RULES.md 全部 8 種錯誤代碼 |
| 單元測試（24 個） | [tests/test_service.py](../tests/test_service.py) | ✅ 全部通過 |

### 實測結果

| 指令 | 結果 |
| --- | --- |
| `python -m unittest discover -s server/verifier -t . -v` | ✅ 24 tests OK |
| `python -m unittest discover -s server/tests -t . -v` | ✅ 6 tests OK（共用測試沒被影響） |
| `python -m mypy` | ✅ no issues（含 `ValidatePractice` Protocol 簽名檢查） |
| `python scripts/generate-contract-types.py --check` | ✅ in sync |
| 變異測試：故意改錯 5 條規則 | ✅ 5 次都有測試失敗，代表測試能抓到規則錯誤 |

環境：Windows 11、Python 3.12.16、`.venv`，並設定 `PYTHONUTF8=1`（原因見第四節）。

### 證明範圍與限制

- 測試**只用人工資料**（`contracts/examples` 與其變形），證明的是「工具本身正確」，**不是**模型失敗證據。
- 這是確定性檢查工具，**不是 Verifier Agent**：不呼叫 LLM、不修改輸入、不自動修正。
- 只檢查硬規則，**無法判斷曲風是否正確或好不好聽**，這部分之後由人工評估。

## 二、給 B 的接線資訊

```python
from server.verifier.service import validate_practice

result = validate_practice(request, planner_result["candidate"])
# result = {"passed": True,  "errors": []}
#       或 {"passed": False, "errors": [{"code", "path", "message"}, ...]}
```

| 情況 | 工具行為 | 建議 B 的處理（依 API.md） |
| --- | --- | --- |
| 全部符合 | `passed=True`、`errors=[]` | 組 GenerationSuccess，回 200 |
| 候選結構錯誤 | `passed=False`，1 個 `SCHEMA_INVALID` | 422 `VALIDATION_FAILED`，附上 `error.validation` |
| 候選違反規則 | `passed=False`，列出全部錯誤 | 422 `VALIDATION_FAILED`，附上 `error.validation` |
| **request 本身不合法** | **拋出 `ValueError`** | 代表 B 沒先驗證 request，屬於 500 `INTERNAL_ERROR` |

- 回傳值保證符合 `ValidationResult` Schema，每個測試都有驗證。
- 任何 candidate（`None`、字串、NaN、多餘欄位……）都不會讓工具拋例外。
- 不修改傳入的 request 和 candidate。
- 同樣的輸入永遠得到同樣的結果。

## 三、需要 B 確認的設計決定

RULES.md 對以下幾點沒有寫清楚，我先選了下面的做法。**如果 B 不同意，請告訴我，我會修改。**

1. **同類錯誤合併成一則**：RULES 要求依 (code, path) 去重，但 `TOO_MANY_SIMULTANEOUS` 和 `FOCUS_REQUIREMENT_MISSING` 的 path 固定是 `/pattern/events`。所以多個小節或拍點的問題會合併成**一則**，全部位置都寫在 message 裡。
   > 例：`未達成練習重點 steady_backbeat。第 3 小節缺少 snare：beat 9（第 3 小節第 2 拍）`
2. **request 不合法時拋 `ValueError`**：RULES 說 D 可以假設 request 已驗證。如果不合法，代表呼叫端有錯，所以不偽裝成候選的錯誤。
3. **結構錯誤只回報第一個**：RULES 規定 Schema 失敗就停止，不再遍歷未知物件，所以只回一個 `SCHEMA_INVALID`。
4. **path 用字串排序**：照規則字面，依 (code, path) 的字串順序排列，所以 `/pattern/events/10` 會排在 `/pattern/events/2` 前面。結果是固定的，但不是數字順序。

另外，錯誤 message 目前是**中文**，方便組內閱讀。如果未來要回饋給 LLM 或給 UI 顯示，需要英文的話再討論（message 不屬於程式判斷用的欄位）。

## 四、發現的問題：Windows 編碼（需要 B 修正）

**現象**：在繁體中文 Windows 上，共用測試 19 個錯誤，`generate-contract-types.py --check` 也直接失敗。錯誤為 `UnicodeDecodeError: 'cp950' codec can't decode...`。

**原因**：`read_text()`、`write_text()` 沒有指定編碼時，Python 在 Windows 上會使用系統編碼（繁中為 Big5／cp950），但專案的 JSON 是 UTF-8。Mac 和 Linux 不會出現這個問題。

**影響位置**（這些檔案歸 B 管，D 沒有修改）：

- [contracts/validation.py:16](../../../contracts/validation.py#L16)：**最重要**，所有用到 `validate_contract` 的程式都會失敗，包括 D 的工具
- [scripts/generate-contract-types.py:13](../../../scripts/generate-contract-types.py#L13)、[:102](../../../scripts/generate-contract-types.py#L102)、[:105](../../../scripts/generate-contract-types.py#L105)
- [server/tests/test_contracts.py](../../tests/test_contracts.py) 第 31、34、43、44、57、62、74 行

**建議修法**：全部加上 `encoding="utf-8"`，例如 `.read_text(encoding="utf-8")`。

**D 目前的繞過方式**：設定使用者環境變數 `PYTHONUTF8=1`。其他 Windows 組員在 B 修好前也可以這樣做。

## 五、還沒完成

| 級別 | 工作 | 狀態 | 卡在哪裡 |
| --- | --- | --- | --- |
| 期中必做 | 測試計畫 `evaluation/TEST_PLAN.md` | ⬜ 下一步 | 無 |
| 期中必做 | 真實模型紀錄 `evaluation/records/` | ⬜ | **等 C** |
| 期中必做 | 至少 2 個真實失敗＋Verification Log＋英文分析 | ⬜ | **等 C** |
| 期中必做 | MCP／Verifier Agent 藍圖（Verifier 部分） | ⬜ | 和 B 一起寫 |
| 期中必做 | HANDOFF.md | ⬜ | 最後寫 |
| 期中加分 | 獨立評估 CLI、批次矩陣、統計報表 | 本輪暫不做 | 必做完成後再決定 |
| 未來／期末 | Verifier Agent、自動修正迴圈 | 只交設計 | — |

## 六、需要 C 配合的事項

真實失敗證據必須來自 C 的模型輸出，不能用人工資料代替。需要 C 提供：

1. **原始回應文字**：`generate_practice` 目前只回傳解析後的 `candidate`，但 SCOPE 要求保存**解析前**的原始回應。需要 C 提供取得方式，例如額外欄位或寫入 log。
2. **模型名稱與 `promptVersion`**：每筆紀錄都要有。
3. **API 金鑰的環境變數名稱**：只要名稱，金鑰本身不放進 Git 或紀錄。
4. **可以呼叫的時間**：拿到後 D 會依測試計畫跑真實請求。

如果 B 能幫忙協調 C 的時程，會很有幫助。
