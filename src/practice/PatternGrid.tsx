import type { CSSProperties } from 'react';
import type { PracticePattern } from '../../contracts';
import { eventPosition } from './timeline';
import { INSTRUMENTS, INSTRUMENT_LABELS } from './validation';

import { describeBeat, subdivisions } from './pattern';
export type EventMark = { kind: 'ontime' | 'early' | 'late' | 'miss'; label: string; cited?: boolean };

export default function PatternGrid({ pattern, cursorStep = null, marks }: {
  pattern: PracticePattern;
  /** 0–63 sixteenth step currently being played during a take. */
  cursorStep?: number | null;
  /** Result marks keyed by original pattern event index. */
  marks?: Map<number, EventMark>;
}) {
  const positions = new Map(pattern.events.map((event, index) => {
    const { bar, step } = eventPosition(event);
    return [`${bar}:${event.instrumentId}:${step}`, { event, index }] as const;
  }));
  return <div className="practice-bars" data-playing={cursorStep === null ? undefined : true}>
    {Array.from({ length: pattern.bars }, (_, bar) => <section key={bar}
      className={cursorStep !== null && Math.floor(cursorStep / 16) === bar ? 'practice-bar practice-bar-current' : 'practice-bar'}>
      <div className="practice-bar-heading"><h3>小節 {String(bar + 1).padStart(2, '0')}</h3><span>4/4</span></div>
      <div className="practice-grid-scroll" tabIndex={0} role="region" aria-label={`第 ${bar + 1} 小節，可水平捲動`}>
        <table className="practice-grid" aria-label={`第 ${bar + 1} 小節節奏格`}>
          <thead><tr><th scope="col"><span className="practice-sr-only">鼓聲</span></th>
            {Array.from({ length: 16 }, (_, step) => <th key={step} scope="col"
              className={`${step % 4 === 0 ? 'practice-beat-start' : ''} ${cursorStep === bar * 16 + step ? 'practice-cursor' : ''}`}>
              {step % 4 === 0 ? step / 4 + 1 : subdivisions[step % 4]}
            </th>)}
          </tr></thead>
          <tbody>{INSTRUMENTS.map((instrument) => <tr key={instrument} className={`instrument-${instrument}`}>
            <th scope="row"><span className="practice-dot" aria-hidden="true" />{INSTRUMENT_LABELS[instrument]}</th>
            {Array.from({ length: 16 }, (_, step) => {
              const found = positions.get(`${bar}:${instrument}:${step}`);
              const event = found?.event;
              const mark = found ? marks?.get(found.index) : undefined;
              const label = `${INSTRUMENT_LABELS[instrument]}，${describeBeat(bar * 4 + step / 4)}${event ? `，力度 ${event.velocity}` : '，休止'}${mark ? `，${mark.label}` : ''}`;
              const classes = [step % 4 === 0 ? 'practice-beat-start' : '', event ? 'practice-event' : '', mark ? `practice-mark-${mark.kind}` : '',
                mark?.cited ? 'practice-cited' : '', cursorStep === bar * 16 + step ? 'practice-cursor' : ''].filter(Boolean).join(' ');
              return <td key={step} className={classes} aria-label={label} title={label}>
                {event ? <span className="practice-hit" style={{ '--hit-level': event.velocity / 127 } as CSSProperties} aria-hidden="true" />
                  : <span className="practice-rest" aria-hidden="true">·</span>}
                {mark && mark.kind !== 'ontime' && <span className="practice-cell-timing" aria-hidden="true">
                  {{ early: '早', late: '晚', miss: '漏' }[mark.kind]}</span>}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
    </section>)}
  </div>;
}
