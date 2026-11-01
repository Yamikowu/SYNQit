# Sound、Sample 與 DAW Output

> 長期產品背景；期中工作以 [團隊範圍](../team/README.md) 與 [Contract v2](../../contracts/README.md) 為準。返回 [規劃導覽](README.md)。


> SYNQit 不只自己發聲，也可以把演奏結果送到 Logic Pro 等 DAW。Output 應該是可組合的，而不是只能二選一。

## Output 概念

核心流程：`Input → Trigger → Output`。

同一個 Trigger 可以有一個或多個 Output。

## Sample Output

SYNQit 自己播放 Sample。Sample 來源規劃：

- SYNQit 內建 Sample
- 使用者上傳音檔
- 使用者直接錄音

第一版 Sample 編輯保持簡單，目標是 Upload / Record → Preview → Trim → Volume → Assign，不往完整 DAW / Sampler 發展。

## MIDI Out / DAW Mode

SYNQit 可以將 Trigger 轉成 MIDI Output，送到 Logic Pro、Ableton、FL Studio 等 DAW，再由使用者自己的 Plugin / Software Instrument 發聲與錄音。

可支援：

- Pass-through：輸入 Note 原樣送出
- Remap：例如 Input Note 36 → Trigger 01 → Output Note 60

## Output 可同時存在

不要限制為 Sample OR MIDI Out。使用者可依情境開關：

- Sample ✓ / MIDI Out ✗：SYNQit 獨立演奏
- Sample ✗ / MIDI Out ✓：DAW / Plugin 負責聲音
- Sample ✓ / MIDI Out ✓：兩者同時運作

## SYNQit 與 DAW 的分工

SYNQit 負責 Layout、Mapping、視覺演奏／練習與 MIDI Routing；Logic 等 DAW 負責專業音源、錄音、混音。SYNQit 不需要長成另一套 DAW。

原始來源：[Notion「Sound、Sample 與 DAW Output」](https://app.notion.com/p/3d488ed3e9318187967dff372826baf7)。
