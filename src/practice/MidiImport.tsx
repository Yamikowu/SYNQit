import { useEffect, useMemo, useRef, useState } from 'react';
import type { InstrumentId, PracticePattern } from '../../contracts';
import { messageOf } from './errors';
import { MAX_BPM, MIN_BPM, SELECTION_BEATS, defaultDrumPreset, maxStartBar, presetMapping, presetNoteName, readMidi, selectRange, simplify,
  type DrumPreset, type MidiSummary, type NoteMapping, type Selection } from './midi-import';
import PatternGrid from './PatternGrid';
import { validatePattern } from './pattern';
import { INSTRUMENTS, INSTRUMENT_LABELS } from './validation';

export default function MidiImport({ disabled, onConfirm, midiMode, previewReady, previewBusy, playing, onPreview, onPreviewOriginal, onStop }: {
  disabled: boolean; onConfirm: (pattern: PracticePattern, label: string, preset: DrumPreset) => void;
  midiMode: boolean; previewReady: boolean; previewBusy: boolean; playing: 'practice' | 'original' | null;
  onPreview: (pattern: PracticePattern, preset: DrumPreset) => void;
  onPreviewOriginal: (selection: Selection, bpm: number) => void; onStop: () => void;
}) {
  const [fileName, setFileName] = useState('');
  const [summary, setSummary] = useState<MidiSummary | null>(null);
  const [error, setError] = useState('');
  const [sourceKey, setSourceKey] = useState('');
  const [startBar, setStartBar] = useState('1');
  // BPM edits and the 4/4 confirmation belong to one selection; changing file, track or start bar asks again.
  const [bpmEdit, setBpmEdit] = useState<{ key: string; value: string } | null>(null);
  const [tsConfirmedFor, setTsConfirmedFor] = useState('');
  const [preset, setPreset] = useState<DrumPreset | 'auto'>('auto');
  const [overrides, setOverrides] = useState<NoteMapping>({});
  const [fileSerial, setFileSerial] = useState(0);
  const pendingFile = useRef(0);

  const bar = Number(startBar);
  const selection = useMemo(() => summary && sourceKey ? selectRange(summary, sourceKey, bar) : null, [summary, sourceKey, bar]);
  const selectionKey = `${fileSerial}|${sourceKey}|${startBar}`;
  const bpm = bpmEdit?.key === selectionKey ? bpmEdit.value : selection?.suggestedBpm ? String(selection.suggestedBpm) : '';
  const setBpm = (value: string) => setBpmEdit({ key: selectionKey, value });
  const tsConfirmed = tsConfirmedFor === selectionKey;
  const setTsConfirmed = (value: boolean) => setTsConfirmedFor(value ? selectionKey : '');

  const bpmValue = Number(bpm);
  const bpmValid = bpm.trim() !== '' && Number.isInteger(bpmValue) && bpmValue >= MIN_BPM && bpmValue <= MAX_BPM;
  const activePreset = preset === 'auto' ? (selection ? defaultDrumPreset(selection) : 'gm') : preset;
  const mapping = useMemo(() => selection ? presetMapping(selection, activePreset, overrides) : {}, [selection, activePreset, overrides]);
  const preview = useMemo(() => selection && !selection.blocked ? simplify(selection, mapping, bpmValid ? bpmValue : 120) : null,
    [selection, mapping, bpmValid, bpmValue]);
  const playableSelection = selection && !selection.blocked && bpmValid && (selection.timeSignature === 'ok' || tsConfirmed);
  useEffect(() => { onStop(); }, [selection, activePreset, overrides, bpm, tsConfirmed, onStop]);
  const reasons = [
    !selection ? '選擇音軌' : null,
    selection?.blocked ?? null,
    selection && !selection.blocked && selection.timeSignature === 'assumed' && !tsConfirmed ? '確認以 4/4 匯入' : null,
    selection && !selection.blocked && !bpmValid ? `填寫 ${MIN_BPM}–${MAX_BPM} 的整數 BPM` : null,
    preview && preview.stats.final === 0 ? '切換鼓組對應，或手動指定至少一個鼓件' : null,
  ].filter((item): item is string => !!item);

  async function choose(file: File | undefined) {
    const serial = ++pendingFile.current;
    setSummary(null); setError(''); setSourceKey(''); setStartBar('1'); setOverrides({}); setPreset('auto');
    setFileSerial(serial);
    setFileName(file?.name ?? '');
    if (!file) return;
    if (!/\.midi?$/i.test(file.name)) { setError('請選擇 .mid 或 .midi 檔案。'); return; }
    try {
      const value = readMidi(new Uint8Array(await file.arrayBuffer()));
      if (serial !== pendingFile.current) return;
      if (!value.sources.length) throw new Error('檔案中沒有含正力度 Note On 的音軌。');
      setSummary(value);
      if (value.sources.length === 1) setSourceKey(value.sources[0].key);
    } catch (reason) { if (serial === pendingFile.current) setError(messageOf(reason)); }
  }

  function confirm() {
    if (disabled || !preview || reasons.length) return;
    try {
      const pattern = validatePattern(preview.pattern, '轉換後的譜面不符合基本譜規則。');
      onConfirm(pattern, `${fileName} · 第 ${bar} 小節起`, activePreset);
    } catch (reason) { setError(messageOf(reason)); }
  }

  return <div className="practice-import">
      <p className="practice-field-help">選一個 MIDI 檔案，取出四小節 4/4 的鼓點。檔案由瀏覽器讀取。</p>
      <label className="practice-file">MIDI 檔案
        <input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" disabled={disabled} onChange={(event) => void choose(event.target.files?.[0])} />
      </label>
      {error && <p className="practice-error" role="alert">{error}</p>}
      {summary && <>
        <details className="practice-disclosure"><summary>檔案資訊</summary><dl className="practice-import-facts">
          <div><dt>格式</dt><dd>Format {summary.format}</dd></div>
          <div><dt>軌數</dt><dd>{summary.trackCount}</dd></div>
          <div><dt>PPQ</dt><dd>{summary.ppq}</dd></div>
          <div><dt>選段</dt><dd>{selection ? `${SELECTION_BEATS} 拍（來源第 ${selection.startBeat}–${selection.endBeat} 拍）` : '—'}</dd></div>
        </dl></details>
        <div className="practice-import-row">
          <label>鼓聲所在的音軌／通道
            <select value={sourceKey} disabled={disabled} onChange={(event) => setSourceKey(event.target.value)}>
              <option value="">請選擇</option>
              {summary.sources.map((source) => <option key={source.key} value={source.key}>
                Track {source.track + 1}{source.trackName ? `「${source.trackName}」` : ''} · Ch {source.channel} · {source.noteCount} 個音</option>)}
            </select>
          </label>
          <label>從第幾小節開始
            <input type="number" min={1} max={sourceKey ? maxStartBar(summary, sourceKey) : undefined} step={1} value={startBar} disabled={disabled || !sourceKey}
              onChange={(event) => setStartBar(event.target.value)} />
          </label>
          <label>BPM（{MIN_BPM}–{MAX_BPM} 整數）
            <input type="number" min={MIN_BPM} max={MAX_BPM} step={1} value={bpm} disabled={disabled || !selection || !!selection.blocked}
              onChange={(event) => setBpm(event.target.value)} aria-describedby="practice-import-tempo" />
          </label>
        </div>
        {selection && <p id="practice-import-tempo" className="practice-field-help">{selection.tempoNote}</p>}
        {selection?.blocked && <p className="practice-error-text" role="alert">{selection.blocked}</p>}
        {selection && !selection.blocked && selection.timeSignature === 'assumed' && <label className="practice-check">
          <input type="checkbox" checked={tsConfirmed} disabled={disabled} onChange={(event) => setTsConfirmed(event.target.checked)} />
          檔案未標示拍號。確認以 4/4 匯入。</label>}
        {selection && !selection.blocked && <>
          <div className="practice-action-row practice-import-listen">
            <button type="button" className="practice-secondary" disabled={disabled || (!playing && (!playableSelection || !previewReady || previewBusy || !preview?.stats.final))}
              onClick={() => playing === 'practice' ? onStop() : preview && onPreview(preview.pattern, activePreset)}>
              {playing === 'practice' ? '停止跟打譜試聽' : '試聽跟打譜'}
            </button>
            {midiMode && <button type="button" className="practice-secondary" disabled={disabled || (!playing && (!playableSelection || !previewReady || previewBusy))}
              onClick={() => playing === 'original' ? onStop() : onPreviewOriginal(selection, bpmValue)}>
              {playing === 'original' ? '停止原 MIDI 試聽' : '試聽原 MIDI'}
            </button>}
          </div>
          {midiMode && !previewReady && <p className="practice-field-help">請在頁首選擇 MIDI Output 後試聽。</p>}
          <label className="practice-import-preset">鼓組對應
            <select value={preset} disabled={disabled} onChange={event => setPreset(event.target.value as DrumPreset | 'auto')}>
              <option value="auto">自動（{activePreset === 'ad2' ? 'AD2' : 'General MIDI'}）</option>
              <option value="ad2">AD2（你的鼓組）</option>
              <option value="gm">General MIDI（標準鼓組）</option>
            </select>
          </label>
          <details className="practice-disclosure"><summary>查看或調整音符對應</summary>
          <div className="practice-table-scroll"><table className="practice-result-table">
            <thead><tr><th scope="col">Note</th><th scope="col">原鼓聲</th><th scope="col">次數</th><th scope="col">跟打鼓件</th></tr></thead>
            <tbody>{selection.noteCounts.map(({ note, count }) => <tr key={note}>
              <td>{note}</td><td>{presetNoteName(activePreset, note) ?? '—'}</td><td>{count}</td>
              <td><select aria-label={`Note ${note} 對應`} value={mapping[note] ?? ''} disabled={disabled}
                onChange={(event) => setOverrides((current) => ({ ...current, [note]: (event.target.value || undefined) as InstrumentId | 'skip' | undefined }))}>
                <option value="">使用鼓組預設</option>
                {INSTRUMENTS.map((id) => <option key={id} value={id}>{INSTRUMENT_LABELS[id]}</option>)}
                <option value="skip">略過</option>
              </select></td>
            </tr>)}</tbody>
          </table></div>
          {Object.keys(overrides).length > 0 && <button type="button" className="practice-secondary" disabled={disabled}
            onClick={() => setOverrides({})}>還原鼓組預設</button>}
          </details>
          {preview && <p className="practice-import-stats" role="status">
            量化（¼ 拍）移動 {preview.stats.moved} · 合併 {preview.stats.merged} · 略過 {preview.stats.skipped} · 最終 {preview.stats.final} 個鼓點</p>}
          {preview && preview.stats.final > 0 && <details className="practice-disclosure">
            <summary>預覽匯入的四小節</summary><PatternGrid pattern={preview.pattern} />
          </details>}
        </>}
        {reasons.length > 0 && <p className="practice-field-help">下一步：{reasons[0]}。</p>}
        <button type="button" className="practice-primary" disabled={disabled || reasons.length > 0} onClick={confirm}>使用這段節奏</button>
      </>}
  </div>;
}
