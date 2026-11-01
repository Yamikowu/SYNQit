# 低延遲與 Timing 原則

> 長期產品背景；期中工作以 [團隊範圍](../team/README.md) 與 [Contract v2](../../contracts/README.md) 為準。返回 [規劃導覽](README.md)。


> 低延遲是 SYNQit 的核心品質要求。目標不是讓使用者看到「延遲很低」，而是讓敲擊感覺自然、跟手。

## 延遲路徑

Controller → MIDI / USB → SYNQit → Sound / MIDI Out → OS / DAW → Audio Device。

App 化不代表延遲自動消失；真正要控制的是整條路徑。

## Timing 與 Sound 分離

收到 Input Event 後，同時分流：

- Practice Engine：依高精度 timestamp 做 Early / Late / Perfect 判定
- Sound / MIDI Output：負責實際發聲或送往 DAW

判定不應等待聲音真的從喇叭播放。

## 時鐘不能依賴畫面

React / 畫面動畫只是呈現「現在應該看到什麼」，不能用動畫碰到判定線的瞬間當作真正時間。Timing Engine 必須有獨立、高精度的時間基準。

## SYNQit Sample

Sample 應預先載入／decode，觸發時直接播放，不要敲下去才讀檔。Web 版優先使用適合低延遲的 Web Audio 路徑。

## Calibration

未來需要 Latency Calibration，並考慮區分 Input Offset、Audio Offset、Visual Offset。

## DAW / External Sound

專業使用者可讓 Logic / 外部硬體負責發聲，SYNQit 只負責 Routing、Gameplay 與 Timing 判定，減少 SYNQit 自己承擔專業音訊引擎的需求。

## 使用環境

Bluetooth Audio 可能帶來明顯延遲，應提示使用有線耳機／喇叭或適合低延遲的 Audio Interface。

原始來源：[Notion「低延遲與 Timing 原則」](https://app.notion.com/p/3d488ed3e93181ea9b69fdbe60900976)。
