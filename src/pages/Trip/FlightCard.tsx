import dayjs from 'dayjs';
import { Doodle } from '../../components/Doodle';
import type { Expense, Flight } from '../../lib/api';
import { airlineOf, airportCode, airportShort, flightMinutes } from '../../lib/flights';
import { landsNextDay } from '../../lib/logic';
import { mapUrl } from '../../lib/maps';

const WEEK = '日一二三四五六';
const DIRECTION = { outbound: '去程', return: '回程' } as const;

function duration(m: number | null) {
  if (m == null) return '';
  const h = Math.floor(m / 60);
  return `約 ${h ? `${h} 小時 ` : ''}${m % 60 ? `${m % 60} 分` : ''}`.trim();
}

interface EndProps {
  code: string;
  name: string;
  terminal: string;
  time: string | null;
  nextDay?: boolean;
  href: string;
}

function End({ code, name, terminal, time, nextDay, href }: EndProps) {
  // 代碼下面的小字：認得的機場用簡稱，不認得就用登記的名稱
  // 有航廈時城市省略，例如「關西 第一航廈」，才不會擠成三行
  const short = (code && airportShort(code)) || (code ? name : '');
  const place = terminal ? [short.split(' ').pop(), terminal].filter(Boolean).join(' ') : short;
  return (
    <a className="fc-end" href={href} target="_blank" rel="noopener">
      <b className={code ? '' : 'long'}>{code || name || '—'}</b>
      {place && <small>{place}</small>}
      <time>
        {time?.slice(0, 5) ?? '--:--'}
        {nextDay && <sup>+1</sup>}
      </time>
    </a>
  );
}

/** 登機證樣式的航班卡：上面色條分去回程，中間是兩端機場和飛行時間，下面是小標籤。 */
export function FlightCard({ direction, flight: f, cost, onEdit }: { direction: Flight['direction']; flight?: Flight; cost?: Expense; onEdit: () => void }) {
  const day = f?.flight_date ? dayjs(f.flight_date) : null;
  const pill = `${DIRECTION[direction]}${day ? `・${day.format('M/D')}（${WEEK[day.day()]}）` : ''}`;
  if (!f) {
    return (
      <article className={`flight-card ${direction}`}>
        <div className="fc-top">
          <span className="pill">{pill}</span>
        </div>
        <p className="hint fc-empty">還沒填{DIRECTION[direction]}航班</p>
        <button type="button" className="btn primary fc-btn" onClick={onEdit}>
          填寫航班
        </button>
      </article>
    );
  }
  const dep = airportCode(f.dep_code, f.airport);
  const arr = airportCode(f.arr_code, f.arrive_airport);
  const airline = f.airline || airlineOf(f.flight_no);
  const tags = [airline, ...f.extras.split('\n'), cost && `${cost.amount.toLocaleString()} ${cost.currency}・${dayjs(cost.spend_date).format('M/D')} 付款`]
    .map((t) => t?.trim())
    .filter(Boolean);
  return (
    <article className={`flight-card ${direction}`}>
      <div className="fc-top">
        <span className="pill">{pill}</span>
        <strong className="fc-no">{f.flight_no}</strong>
      </div>
      <div className="fc-route">
        <End code={dep} name={f.airport} terminal={f.dep_terminal} time={f.flight_time} href={mapUrl(f.map_provider, f.airport || dep)} />
        <div className="fc-mid" aria-hidden="true">
          <svg viewBox="0 0 100 30" preserveAspectRatio="none">
            <path d="M4 26Q50 -6 96 26" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7" />
          </svg>
          <span className="fc-plane">
            <Doodle name="plane" size={40} />
          </span>
          <small>{duration(flightMinutes(dep, arr, f.flight_time, f.arrive_time))}</small>
        </div>
        <End code={arr} name={f.arrive_airport} terminal={f.arr_terminal} time={f.arrive_time} nextDay={landsNextDay(f)} href={mapUrl(f.map_provider, f.arrive_airport || arr)} />
      </div>
      {tags.length > 0 && (
        <ul className="fc-tags">
          {tags.map((t, k) => (
            <li key={k}>{t}</li>
          ))}
        </ul>
      )}
      <button type="button" className="btn primary fc-btn" onClick={onEdit}>
        編輯航班
      </button>
    </article>
  );
}
