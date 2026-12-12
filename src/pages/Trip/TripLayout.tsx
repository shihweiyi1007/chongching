import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { Doodle } from '../../components/Doodle';
import { EmptyState, LoadError, Loading, Sticker } from '../../components/ui';
import { useTrips } from '../../lib/api';
import TripForm from '../Home/TripForm';
import ItineraryTab from './ItineraryTab';
import LedgerTab from './LedgerTab';
import NoticeTab from './NoticeTab';
import ShoppingTab from './ShoppingTab';
import TodoTab from './TodoTab';

const TABS = [
  { key: 'itinerary', label: '行程', icon: <Doodle name="map" />, Page: ItineraryTab },
  { key: 'ledger', label: '帳本', icon: <Doodle name="coin" />, Page: LedgerTab },
  { key: 'shopping', label: 'buy buy~', icon: <Doodle name="bag" />, Page: ShoppingTab },
  { key: 'notice', label: '旅遊小幫手！', icon: <Sticker name="alert" size={34} />, Page: NoticeTab },
  { key: 'todo', label: '待辦清單', icon: <Sticker name="write" size={34} />, Page: TodoTab },
];

export default function TripLayout() {
  const { id, tab } = useParams();
  const { data: trips, error } = useTrips();
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  if (error) return <LoadError error={error} />;
  if (!trips) return <Loading />;
  const trip = trips.find((t) => t.id === id);
  if (!trip) {
    return (
      <EmptyState sticker="puzzled">
        找不到這趟旅行，可能已經刪除了。<Link to="/">回首頁</Link>
      </EmptyState>
    );
  }

  const { Page } = TABS.find((t) => t.key === tab) ?? TABS[0];
  return (
    <>
      <main className="trip-page">
        <header className="trip-head row between">
          <Link className="btn small" to="/" aria-label="回首頁">
            ‹
          </Link>
          <div>
            <h1>{trip.name}</h1>
            <p>
              {dayjs(trip.start_date).format('YYYY/M/D')} – {dayjs(trip.end_date).format('M/D')}・{trip.location}
            </p>
          </div>
          <button className="btn small" onClick={() => setEditing(true)}>
            編輯
          </button>
        </header>
        <Page key={trip.id} trip={trip} day={day} onDay={setDay} />
      </main>
      <nav className="tabbar" aria-label="旅行選單">
        {TABS.map((t) => (
          <NavLink
            key={t.key}
            replace
            to={`/trip/${trip.id}/${t.key}`}
            className={({ isActive }) => (isActive || (!tab && t.key === 'itinerary') ? 'active' : '')}
          >
            {t.icon}
            {t.label}
          </NavLink>
        ))}
      </nav>
      {editing && <TripForm trip={trip} onClose={() => setEditing(false)} />}
    </>
  );
}
