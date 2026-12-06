import { Credits } from '../../components/Credits';
import dayjs from 'dayjs';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Doodle } from '../../components/Doodle';
import { DeleteButton, EmptyState, LoadError, Loading, Modal, Sticker } from '../../components/ui';
import { useRemove, useSaveSetting, useSetting, useTrips, type TripWithStats } from '../../lib/api';
import { averageRate, averageRating, rainbowColors, splitTrips, totalTwd } from '../../lib/logic';
import Calendar from './Calendar';
import TripForm from './TripForm';

const range = (t: TripWithStats) =>
  `${dayjs(t.start_date).format('YYYY/M/D')} – ${dayjs(t.end_date).format('YYYY/M/D')}`;

function countdown(trip: TripWithStats, today: string) {
  const days = dayjs(trip.start_date).diff(dayjs(today), 'day');
  return days > 0 ? `還有 ${days} 天` : '旅行中！';
}

function DoneStats({ trip }: { trip: TripWithStats }) {
  const rating = averageRating(trip.itinerary_items);
  const rate = averageRate(trip.expenses, trip.currency);
  return (
    <dl className="stats">
      <div>
        <dt>評價</dt>
        <dd>{rating == null ? '還沒評分' : `★ ${rating.toFixed(1)}`}</dd>
      </div>
      <div>
        <dt>總花費</dt>
        <dd>NT$ {Math.round(totalTwd(trip.expenses)).toLocaleString()}</dd>
      </div>
      {trip.currency !== 'TWD' && (
        <div>
          <dt>平均匯率</dt>
          <dd>{rate == null ? '沒有紀錄' : `1 ${trip.currency} = ${rate.toPrecision(4)}`}</dd>
        </div>
      )}
    </dl>
  );
}

function Declaration({ onClose }: { onClose: () => void }) {
  const setting = useSetting('declaration');
  const save = useSaveSetting('declaration');
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Modal className="sticky-note" title="旅遊聲明" onClose={onClose}>
      <Sticker name="hug" size={110} />
      {draft == null ? (
        <>
          <p className="note-text">
            {setting.isPending ? '讀取中…' : setting.error ? `讀取失敗：${setting.error.message}` : setting.data || '約法三章還沒寫，兩個人討論好再填上來。'}
          </p>
          {setting.isSuccess && (
            <button className="btn" onClick={() => setDraft(setting.data)}>
              編輯
            </button>
          )}
        </>
      ) : (
        <>
          <textarea aria-label="旅遊聲明內容" rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="btn" disabled={save.isPending} onClick={() => save.mutate(draft, { onSuccess: () => setDraft(null) })}>
            儲存
          </button>
        </>
      )}
    </Modal>
  );
}

export default function HomePage() {
  const { data: trips, error } = useTrips();
  const remove = useRemove('trips');
  const [editing, setEditing] = useState<TripWithStats | 'new' | null>(null);
  const [declaring, setDeclaring] = useState(false);

  if (error) return <LoadError error={error} />;
  if (!trips) return <Loading />;

  const today = dayjs().format('YYYY-MM-DD');
  const { planning, done } = splitTrips(trips, today);
  const colors = rainbowColors(trips);

  const card = (trip: TripWithStats, finished: boolean) => (
    <li key={trip.id} className="card trip" style={{ borderTopColor: colors.get(trip.id) }}>
      <Link to={`/trip/${trip.id}`}>
        <h3>{trip.name}</h3>
        <p>
          <Doodle name="map" size={22} /> {trip.location}
        </p>
        <p>{range(trip)}</p>
        {finished ? <DoneStats trip={trip} /> : <strong>{countdown(trip, today)}</strong>}
      </Link>
      <div className="row">
        <button type="button" className="btn-text" onClick={() => setEditing(trip)}>
          編輯
        </button>
        <DeleteButton what={trip.name} onConfirm={() => remove.mutateAsync(trip.id)} />
      </div>
    </li>
  );

  return (
    <main className="home">
      <header className="hero">
        <button className="btn small declare" onClick={() => setDeclaring(true)}>
          旅遊聲明
        </button>
        <Sticker name="wave" size={130} />
        <h1>KJ 旅遊日記</h1>
      </header>

      <Calendar trips={trips} />

      <h2 className="section-title">KJ 旅行</h2>
      <div className="columns">
        <section>
          <header className="row between">
            <h3>
              <Sticker name="backpack" size={44} /> 正在規劃
            </h3>
            <button className="btn primary small" onClick={() => setEditing('new')}>
              ＋ 新增旅行
            </button>
          </header>
          {planning.length ? (
            <ul className="trips">{planning.map((t) => card(t, false))}</ul>
          ) : (
            <EmptyState sticker="walk">還沒有計畫，下一站去哪裡？</EmptyState>
          )}
        </section>
        <section>
          <header className="row between">
            <h3>
              <Sticker name="thumbs" size={44} /> 已完成
            </h3>
          </header>
          {done.length ? (
            <ul className="trips">{done.map((t) => card(t, true))}</ul>
          ) : (
            <EmptyState sticker="sleep">玩回來的旅行會收在這裡。</EmptyState>
          )}
        </section>
      </div>

      <Credits />
      {editing && <TripForm trip={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {declaring && <Declaration onClose={() => setDeclaring(false)} />}
    </main>
  );
}
