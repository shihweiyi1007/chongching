import dayjs from 'dayjs';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sticker } from '../../components/ui';
import type { Trip } from '../../lib/api';
import { RAINBOW, rainbowColors, rainbowCount } from '../../lib/logic';

export default function Calendar({ trips }: { trips: Trip[] }) {
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const colors = rainbowColors(trips);
  const sorted = [...trips].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const today = dayjs().format('YYYY-MM-DD');
  const days = Array.from({ length: month.daysInMonth() }, (_, i) => month.add(i, 'day').format('YYYY-MM-DD'));
  const progress = trips.length % RAINBOW.length;

  const renderDay = (date: string) => {
    const label = Number(date.slice(8));
    const here = sorted.filter((t) => t.start_date <= date && date <= t.end_date);
    const className = `day${date === today ? ' today' : ''}`;
    if (!here.length) {
      return (
        <span key={date} className={className}>
          {label}
        </span>
      );
    }
    const first = colors.get(here[0].id);
    const second = here[1] && colors.get(here[1].id);
    const edge = `${here.some((t) => t.start_date === date) ? ' first' : ''}${here.some((t) => t.end_date === date) ? ' last' : ''}`;
    return (
      <Link
        key={date}
        to={`/trip/${here[0].id}`}
        className={`${className} marked${edge}`}
        style={{ background: second ? `linear-gradient(${first} 50%, ${second} 50%)` : first }}
        aria-label={`${date} ${here.map((t) => t.name).join('、')}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <section className="calendar-wrap">
      <div className="card calendar">
        <header className="row between">
          <button className="btn small" aria-label="上個月" onClick={() => setMonth(month.subtract(1, 'month'))}>
            ‹
          </button>
          <h2>{month.format('YYYY 年 M 月')}</h2>
          <button className="btn small" aria-label="下個月" onClick={() => setMonth(month.add(1, 'month'))}>
            ›
          </button>
        </header>
        <div className="days">
          {['日', '一', '二', '三', '四', '五', '六'].map((w) => (
            <b key={w}>{w}</b>
          ))}
          {Array.from({ length: month.day() }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {days.map(renderDay)}
        </div>
      </div>
      <aside className="card rainbow">
        <Sticker name="cheer" size={84} />
        <strong>彩虹 × {rainbowCount(trips.length)}</strong>
        <div className="dots" role="img" aria-label={`下一道彩虹 ${progress} / ${RAINBOW.length}`}>
          {RAINBOW.map((c, i) => (
            <i key={c} style={i < progress ? { background: c } : undefined} />
          ))}
        </div>
      </aside>
    </section>
  );
}
