import { useMemo, useState } from 'react';
import type { InstrumentId, PracticePattern } from '../../contracts';
import { messageOf } from './errors';
import { GM_NAMES, GM_SUGGESTION, MAX_BPM, MIN_BPM, SELECTION_BEATS, maxStartBar, readMidi, selectRange, simplify, type MidiSummary, type NoteMapping } from './midi-import';
import PatternGrid from './PatternGrid';
import { validatePattern } from './pattern';
import { INSTRUMENTS, INSTRUMENT_LABELS } from './validation';

export default function MidiImport({ disabled, onConfirm }: { disabled: boolean; onConfirm: (pattern: PracticePattern, label: string) => void }) {
  const [fileName, setFileName] = useState('');
  const [summary, setSummary] = useState<MidiSummary | null>(null);
  const [error, setError] = useState('');
  const [sourceKey, setSourceKey] = useState('');
  const [startBar, setStartBar] = useState('1');
  // BPM edits and the 4/4 confirmation belong to one selection; changing file, track or start bar asks again.
  const [bpmEdit, setBpmEdit] = useState<{ key: string; value: string } | null>(null);
  const [tsConfirmedFor, setTsConfirmedFor] = useState('');
  const [mapping, setMapping] = useState<NoteMapping>({});
  const [done, setDone] = useState('');
  const [fileSerial, setFileSerial] = useState(0);

  const bar = Number(startBar);
  const selection = useMemo(() => summary && sourceKey ? selectRange(summary, sourceKey, bar) : null, [summary, sourceKey, bar]);
  const selectionKey = `${fileSerial}|${sourceKey}|${startBar}`;
  const bpm = bpmEdit?.key === selectionKey ? bpmEdit.value : selection?.suggestedBpm ? String(selection.suggestedBpm) : '';
  const setBpm = (value: string) => { setBpmEdit({ key: selectionKey, value }); setDone(''); };
  const tsConfirmed = tsConfirmedFor === selectionKey;
  const setTsConfirmed = (value: boolean) => setTsConfirmedFor(value ? selectionKey : '');

  const bpmValue = Number(bpm);
  const bpmValid = bpm.trim() !== '' && Number.isInteger(bpmValue) && bpmValue >= MIN_BPM && bpmValue <= MAX_BPM;
  const unmapped = selection?.noteCounts.filter((item) => mapping[item.note] === undefined) ?? [];
  const preview = selection && !selection.blocked ? simplify(selection, mapping, bpmValid ? bpmValue : 120) : null;
  const reasons = [
    !selection ? '選擇音軌' : null,
    selection?.blocked ?? null,
    selection && !selection.blocked && selection.timeSignature === 'assumed' && !tsConfirmed ? '確認以 4/4 匯入' : null,
    selection && !selection.blocked && !bpmValid ? `填寫 ${MIN_BPM}–${MAX_BPM} 的整數 BPM` : null,
    unmapped.length ? `指定 Note ${unmapped.map((item) => item.note).join('、')} 的鼓件或略過` : null,
    preview && unmapped.length === 0 && preview.stats.final === 0 ? '至少保留一個鼓點（目前全部略過或譜為空）' : null,
  ].filter((item): item is string => !!item);

  async function choose(file: File | undefined) {
    setSummary(null); setError(''); setSourceKey(''); setStartBar('1'); setMapping({}); setDone('');
    setFileSerial((value) => value + 1);
    if (!file) return;
    setFileName(file.name);
    if (!/\.midi?$/i.test(file.name)) { setError('請選擇 .mid 或 .midi 檔案。'); return; }
    try {
      const value = readMidi(new Uint8Array(await file.arrayBuffer()));
      if (!value.sources.length) throw new Error('檔案中沒有含正力度 Note On 的音軌。');
      setSummary(value);
      if (value.sources.length === 1) setSourceKey(value.sources[0].key);
    } catch (reason) { setError(messageOf(reason)); }
  }

  function suggest() {
    if (!selection) return;
    setMapping((current) => {
      const next = { ...current };
      for (const { note } of selection.noteCounts) if (next[note] === undefined) next[note] = GM_SUGGESTION[note] ?? 'skip';
      return next;
    });
  }

  function confirm() {
    if (!preview || reasons.length) return;
    try {
      const pattern = validatePattern(preview.pattern, '轉換後的譜面不符合基本譜規則。');
      onConfirm(pattern, `${fileName} · 第 ${bar} 小節起`);
      setDone(`已匯入 ${pattern.events.length} 個鼓點，可在上方預覽、播放與跟打。`);
    } catch (reason) { setError(messageOf(reason)); }
  }

  return <details className="practice-import">
    <summary><span className="practice-section-label">IMPORT / MIDI</span><strong>匯入 MIDI 節奏</strong><span className="practice-field-help">轉成四小節 4/4 三鼓件練習；檔案只在瀏覽器內解析，不會上傳。</span></summary>
    <div className="practice-import-body">
      <label className="practice-file">MIDI 檔案
        <input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" disabled={disabled} onChange={(event) => void choose(event.target.files?.[0])} />
      </label>
      {error && <p className="practice-error" role="alert">{error}</p>}
      {summary && <>
        <dl className="practice-import-facts">
          <div><dt>格式</dt><dd>Format {summary.format}</dd></div>
          <div><dt>軌數</dt><dd>{summary.trackCount}</dd></div>
          <div><dt>PPQ</dt><dd>{summary.ppq}</dd></div>
          <div><dt>選段</dt><dd>{selection ? `${SELECTION_BEATS} 拍（來源第 ${selection.startBeat}–${selection.endBeat} 拍）` : '—'}</dd></div>
        </dl>
        <div className="practice-import-row">
          <label>音軌／Channel
            <select value={sourceKey} disabled={disabled} onChange={(event) => { setSourceKey(event.target.value); setDone(''); }}>
              <option value="">請選擇</option>
              {summary.sources.map((source) => <option key={source.key} value={source.key}>
                Track {source.track + 1}{source.trackName ? `「${source.trackName}」` : ''} · Ch {source.channel} · {source.noteCount} 個音</option>)}
            </select>
          </label>
          <label>起始小節（從 1 起算）
            <input type="number" min={1} max={sourceKey ? maxStartBar(summary, sourceKey) : undefined} step={1} value={startBar} disabled={disabled || !sourceKey}
              onChange={(event) => { setStartBar(event.target.value); setDone(''); }} />
          </label>
          <label>BPM（{MIN_BPM}–{MAX_BPM} 整數）
            <input type="number" min={MIN_BPM} max={MAX_BPM} step={1} value={bpm} disabled={disabled || !selection || !!selection.blocked}
              onChange={(event) => setBpm(event.target.value)} aria-describedby="practice-import-tempo" />
          </label>
        </div>
        {selection && <p id="practice-import-tempo" className="practice-field-help">{selection.tempoNote}</p>}
        {selection?.blocked && <p className="practice-error-text" role="alert">{selection.blocked}</p>}
        {selection && !selection.blocked && selection.timeSignature === 'assumed' && <label className="practice-check">
          <input type="checkbox" checked={tsConfirmed} onChange={(event) => setTsConfirmed(event.target.checked)} />
          檔案沒有標示拍號，待確認：以 4/4 匯入</label>}
        {selection && !selection.blocked && <>
          <div className="practice-import-mapping-heading">
            <h3>音符對應鼓件</h3>
            <button type="button" className="practice-secondary" onClick={suggest} disabled={disabled}>未指定者套用 GM 鼓組建議</button>
          </div>
          <div className="practice-table-scroll"><table className="practice-result-table">
            <thead><tr><th scope="col">Note</th><th scope="col">GM 名稱</th><th scope="col">次數</th><th scope="col">對應</th></tr></thead>
            <tbody>{selection.noteCounts.map(({ note, count }) => <tr key={note}>
              <td>{note}</td><td>{GM_NAMES[note] ?? '—'}</td><td>{count}</td>
              <td><select aria-label={`Note ${note} 對應`} value={mapping[note] ?? ''} disabled={disabled}
                onChange={(event) => setMapping((current) => ({ ...current, [note]: (event.target.value || undefined) as InstrumentId | 'skip' | undefined }))}>
                <option value="">請指定</option>
                {INSTRUMENTS.map((id) => <option key={id} value={id}>{INSTRUMENT_LABELS[id]}</option>)}
                <option value="skip">略過</option>
              </select></td>
            </tr>)}</tbody>
          </table></div>
          {preview && <p className="practice-import-stats" role="status">
            量化（¼ 拍）移動 {preview.stats.moved} · 合併 {preview.stats.merged} · 略過 {preview.stats.skipped} · 最終 {preview.stats.final} 個鼓點</p>}
          {preview && unmapped.length === 0 && preview.stats.final > 0 && <PatternGrid pattern={preview.pattern} />}
        </>}
        {reasons.length > 0 && <p className="practice-field-help">還需要：{reasons.join('；')}。</p>}
        <button type="button" className="practice-primary" disabled={disabled || reasons.length > 0} onClick={confirm}>確認匯入並使用這段節奏</button>
        {done && <p role="status" className="practice-import-done">{done}</p>}
      </>}
    </div>
  </details>;
}
