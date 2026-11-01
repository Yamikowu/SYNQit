# SYNQit — English Script and Chinese Rehearsal Notes

Version: 2026-11-01 (Asia/Taipei). 10 main slides + 4 Q&A appendix slides.

## Timing and speakers

Main schedule: 8:00 including a planned 90-second video. Current draft has a real screenshot, not a video. Reading time is a budget, not a completed timed rehearsal.

- Two speakers: slides 1–5 (4:00), slides 6–10 (4:00).
- Three speakers: slides 1–4 (2:05), slides 5–7 (3:35), slides 8–10 (2:20).
- Two-speaker handoff after slide 5: “Now we will examine what went wrong in real model outputs.”
- Three-speaker handoff after slide 4: “Next, we will demonstrate the prototype and inspect its failures.”
- Three-speaker handoff after slide 7: “These cases lead to the limits of our checks and our proposed architecture.”

影片約 90 秒與英文旁白同步，不是在 8 分鐘之外額外播放。建議整體口速約 105–115 words/min，依影片留白調整；正式彩排後再定稿。


## Slide 1 — SYNQit: An AI Drum Teacher
**Budget:** 0:00–0:20 (20 seconds)

### English
Our goal is an AI drum teacher for people who do not know drums or cannot yet play the music they like. Our current prototype tests short exercise generation and verification. We will demonstrate it, inspect real failures, and present a plan for progressive practice and feedback.

### 中文提示
目標是 AI 鼓老師；目前只有短練習生成與驗證，不說已經會教學診斷。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 2 — Learning the Music You Want to Play
**Budget:** 0:20–1:00 (40 seconds)

### English
Our target users include complete beginners and learners whose favorite songs are beyond their current ability. They need explanations, manageable exercises, and specific feedback after playing. Our future goal is to import a MIDI score, simplify it without losing its recognizable rhythm, and gradually restore the original difficulty. Advanced variations could follow. This is a product hypothesis, not a validated learning outcome. The current three-style generator is a technical starting point, not evidence that we already preserve a song's identity.

### 中文提示
完整情境：不懂鼓→聊天學概念→目標曲太難→保留特色地簡化→逐步還原。強調是未來方向，不宣稱已做 MIDI 匯入或效果研究。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 3 — Current PoC and Evaluation Metrics
**Budget:** 1:00–1:30 (30 seconds)

### English
Today, the PoC generates four-bar exercises with three drum sounds. Two verified chat runs took about two point seven five and three point four three seconds at the backend. Our proposed target is thirty seconds. Historical strict-prompt candidates passed seven out of seven checks, with one additional provider failure. Future evaluation must also assess preserved song features and useful teaching feedback. Those capabilities and their quality measurements are not implemented yet.

### 中文提示
目前 PoC 的統計與長期產品品質分開。保留原曲特徵、回饋有幫助與進步都尚未測得。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 4 — Current System 1 Pipeline
**Budget:** 1:30–2:05 (35 seconds)

### English
The current interface sends the request, recent conversation, and selected pattern to a Python API. One LLM call returns a reply and an optional candidate. We preserve the original response before checking it. The rule validator checks structure and explicit musical constraints. Only a verified candidate can be played. This is a fixed function pipeline. The model does not autonomously choose tools, and there is no automatic repair loop.

### 中文提示
依最新多輪入口說明；不是舊版先解讀再確認。Rule Validator 是固定工具，不是 Agent。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 5 — Prototype Demonstration
**Budget:** 2:05–4:00 (115 seconds)

### English
This recording will show the real workflow. First, the learner requests an eighty-BPM beginner Funk exercise. After verification, the four-bar pattern appears and can be played. Next, the learner asks for seventy BPM while keeping everything else unchanged. In our saved acceptance run, the event array stayed identical. Selecting the earlier reply restores the eighty-BPM pattern without another model call. The current slide contains genuine screenshots; the demonstration video and an audible playback check are still pending.

### 中文提示
初版照讀最後一句待補狀態，不要假裝正在播放影片。補入影片後，最後一句改為：This demonstrates generation, playback, and a tempo-only revision. 影片預留 90 秒；有解說的片段同步說，不額外加時。

### Cue
影片預留90秒，初稿仍為真實截圖；影片與旁白同步計時。

## Slide 6 — Failure 1: Invalid Numeric Output
**Budget:** 4:00–4:50 (50 seconds)

### English
Our first failure comes from a real baseline-model response. The JSON was readable, but it contained fractional velocities such as zero point nine. Our contract requires integer velocities from one to one hundred twenty-seven. The saved response also contains beats outside the four-bar range. Rule Validator rejected the candidate at the first schema error. The beat-range observation comes from a separate inspection of the unchanged response. A stricter prompt states the numeric scales explicitly, but the independent check remains necessary.

### 中文提示
案例 V1-01。正式 Rule Validator 先抓到小數力度；超界拍點是另外檢視原件，不說成同次 Rule Validator 全部回報。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 7 — Failure 2: Incorrect Beat Coordinates
**Budget:** 4:50–5:40 (50 seconds)

### English
The second response was generated for kick coordination. Our zero-based contract requires kicks at beats zero and two in each bar. The actual kicks missed every required position. This illustrates a coordinate mismatch between musical beat names and the machine representation. This candidate also failed schema validation, so Rule Validator never reached its focus check. The coordinate diagnosis is our inspection of the original events. We addressed the prompt ambiguity by listing absolute beat positions, while keeping validation separate from generation.

### 中文提示
案例 V1-02。第 1／3 拍的音樂說法與 0／2 座標不同；兩案同批但為不同真實請求。避免宣稱已證明模型內部原因。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 8 — What Rule Validation Misses
**Budget:** 5:40–6:00 (20 seconds)

### English
Asking for fewer snares removed all eight, yet an offline Rule Validator check passed. This is an ambiguous intent risk. A future teacher must check whether simplification preserves the musical idea, not merely whether the notes satisfy hard rules.

### 中文提示
Rule Validator 關閉原件，後續離線重驗通過。這是未來「保留特色」需要額外驗證的動機；不可把歧義說成確定模型錯誤。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 9 — Proposed Tutor and Verifier Agents
**Budget:** 6:00–7:15 (75 seconds)

### English
We propose two agents with distinct responsibilities. The Tutor plans lessons, explains concepts, and proposes exercises from goals and performance evidence. The Verifier independently checks the plan against the request, difficulty limits, and preserved musical features. Both use a Model Context Protocol, or MCP, client to access controlled tools. Deterministic tools should measure timing errors, missed notes, and score differences. Agents interpret those results; they should not invent measurements. This separation supports review of teaching recommendations. Two models can still share mistakes, so ambiguous musical judgments require human review. The agents and MCP interfaces remain future work.

### 中文提示
Tutor 負責教學與提案，Verifier 獨立檢查依據。分析與映射是工具，不為了數量各拆 Agent。MIDI 時間與力度無法判斷握棒姿勢。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Slide 10 — Progressive Practice Roadmap
**Budget:** 7:15–8:00 (45 seconds)

### English
Our roadmap starts with the existing generator. Next comes MIDI-based practice: preserve important rhythmic features, simplify the score, and increase difficulty toward the original. Performance tools would identify timing problems and support targeted feedback. Later, Layout integration would connect real instruments and propose MIDI mappings, checked for conflicts and confirmed by the user. The host would allow at most two repairs after generation, with a proposed one-hundred-eighty-second limit. Musical naturalness and learning benefit require human evaluation, not just an agent's approval.

### 中文提示
先做曲目漸進練習和演奏回饋，再整合 Layout。哪些特徵可簡化需定義並由人工評估。修正上限為藍圖提案。

### Cue
指向本頁重點；未來規劃必須說 proposed / planned。

## Q&A — 3 minutes

Prepare 15–25 second answers; open appendix only when needed.

### Why use an LLM instead of templates?
An LLM supports flexible requests and conversational revisions. Templates remain a useful baseline. We have not yet shown that our LLM approach improves learning outcomes.

中文：LLM 提供文字彈性；模板是合理比較基準，沒有證明教學成效。

### How do you know the output is Funk?
The style label and Rule Validator result do not establish stylistic quality. For future MIDI simplification, we will compare key rhythmic features and use human listening judgments. We have not yet implemented that evaluation.

中文：風格字串不是風格品質，要另做人工聽感評估。

### Are the two failure cases too similar?
They are two distinct real requests from the same baseline batch. Both fail Schema first, but our second inspection exposes a separate coordinate and practice-goal problem. We do not claim they cover every failure type.

中文：承認兩案同批、皆先敗於 Schema；第二案另有拍點與練習目標問題，不宣稱錯誤類型完整。

### Does Rule Validator passing mean the model understood the user?
No. Rule Validator compares the candidate with explicit resolved conditions. It does not independently prove that those conditions represent the original language. The fewer-snares example shows this boundary.

中文：Rule Validator 檢查模型整理後條件，沒有獨立證明完整理解原文。

### What does MCP add?
MCP provides a standard interface for controlled tools and evidence retrieval. The Tutor proposes lessons, while the Verifier checks evidence and constraints independently. Timing analysis and MIDI mapping remain tools, not extra agents. This design must still be compared with a simpler single-agent baseline.

中文：介面標準化，不是換 transport 就消除幻覺。

### How would you stop repeated repairs?
Our proposal allows at most two repairs after the initial generation, plus a one-hundred-eighty-second task deadline. Repeated failure or exhausted limits stops the task. Provider failures ask for user action.

中文：最多三次生成；兩次修正及 180 秒皆是未來提案。

### Why React when the guideline recommends Python?
We retained an existing React interface and kept the AI pipeline in Python. We acknowledge that this differs from the recommended UI approach. We do not claim prior approval for that exception.

中文：保留前端但承認與指引有差異，不能說老師已核准。

### Have you measured learning gains?
Not yet. Our evidence supports technical feasibility, specific model failures, and limited acceptance observations. A future learner study is needed before claiming educational effectiveness.

中文：僅證明技術可行與有限樣本，尚無學習成效實驗。

## Before presenting

- 補入真實影片並確認教室可播放聲音。
- 加入實際組員姓名與分工；不要留下虛構姓名。
- 以秒錶做兩人或三人完整彩排，含交接與影片。
- 不把歷史 baseline、舊兩階段入口與目前 chat v1.1 混稱同版。
- 待補影片與人工聽感未完成前，本稿屬可審閱初稿。

## Additional product-direction questions

### Why two agents rather than one?
They separate teaching proposals from independent checking. This is a design rationale, not proof that two agents perform better. We would compare them with a single-agent baseline using the same tools, test cases, latency, cost, and error detection criteria.

中文：多代理是有理由的提案，不是已證明必要；之後用相同工具和案例比較單代理。

### What does preserving the song mean?
We would first define important accents, rhythmic motifs, and section structure. Simplification should retain those agreed features while reducing difficulty. Human listening and playing evaluations are needed; MIDI alone may not capture all expressive information.

中文：保留重拍、動機與段落的定義尚待研究，不能保證不違和。

### Can you diagnose technique from MIDI?
MIDI can support timing, missed-note, extra-note, and velocity analysis. It cannot by itself establish posture, grip, or movement quality.

中文：演奏資料可評節奏，不能越界評姿勢或握棒。
