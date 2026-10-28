import type { CSSProperties } from 'react';
import type { PracticePattern } from '../../contracts';
import { eventPosition } from './timeline';
import { INSTRUMENTS, INSTRUMENT_LABELS } from './validation';

const subdivisions = ['', 'e', '&', 'a'];

export default function PatternGrid({ pattern }: { pattern: PracticePattern }) {
  const positions = new Map(pattern.events.map((event) => {
    const { bar, step } = eventPosition(event);
    return [`${bar}:${event.instrumentId}:${step}`, event] as const;
  }));
  return <div className="practice-bars">
    {Array.from({ length: pattern.bars }, (_, bar) => <section key={bar} className="practice-bar">
      <div className="practice-bar-heading"><h3>小節 {String(bar + 1).padStart(2, '0')}</h3><span>4/4</span></div>
      <div className="practice-grid-scroll" tabIndex={0} role="region" aria-label={`第 ${bar + 1} 小節，可水平捲動`}>
        <table className="practice-grid" aria-label={`第 ${bar + 1} 小節節奏格`}>
          <thead><tr><th scope="col"><span className="practice-sr-only">鼓聲</span></th>
            {Array.from({ length: 16 }, (_, step) => <th key={step} scope="col" className={step % 4 === 0 ? 'practice-beat-start' : ''}>
              {step % 4 === 0 ? step / 4 + 1 : subdivisions[step % 4]}
            </th>)}
          </tr></thead>
          <tbody>{INSTRUMENTS.map((instrument) => <tr key={instrument} className={`instrument-${instrument}`}>
            <th scope="row"><span className="practice-dot" aria-hidden="true" />{INSTRUMENT_LABELS[instrument]}</th>
            {Array.from({ length: 16 }, (_, step) => {
              const event = positions.get(`${bar}:${instrument}:${step}`);
              const label = `${INSTRUMENT_LABELS[instrument]}，第 ${bar + 1} 小節第 ${step / 4 + 1} 拍${event ? `，力度 ${event.velocity}` : '，休止'}`;
              return <td key={step} className={`${step % 4 === 0 ? 'practice-beat-start' : ''} ${event ? 'practice-event' : ''}`} aria-label={label} title={label}>
                {event ? <span className="practice-hit" style={{ '--hit-level': event.velocity / 127 } as CSSProperties} aria-hidden="true" />
                  : <span className="practice-rest" aria-hidden="true">·</span>}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
    </section>)}
  </div>;
}
