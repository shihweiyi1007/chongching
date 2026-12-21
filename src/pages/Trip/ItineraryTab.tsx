import dayjs from 'dayjs';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState, LoadError, Loading, StarRating, Sticker } from '../../components/ui';
import { lodgingMapName, useRows, useSave, useShiftTimes, type Flight, type Item, type Lodging, type Transport, type Trip } from '../../lib/api';
import { areaName, clock, flightClock, groupOverlaps, legAfter, legTimes, nextStart, reflow, placesOn, toMinutes, tripDays, tripPlaces, type TripPlace } from '../../lib/logic';
import { mapUrl, type LatLng } from '../../lib/maps';
import { LineIcon } from '../../components/LineIcon';
import { PhotoViewer } from '../../components/PhotoAlbum';
import { MODES } from '../../lib/routes';
import { ITEM_CATEGORIES } from './categories';
import { DayMap, WeatherStrip, type Stop } from './DayOverview';
import DayTitle from './DayTitle';
import ItemForm from './ItemForm';
import TransportForm from './TransportForm';
import WishList from './WishList';
import { Vehicle } from './Vehicle';

const posOf = (p: { lat: number | null; lng: number | null }): LatLng | null =>
  p.lat != null && p.lng != null ? [p.lat, p.lng] : null;

const titleOf = (i: Item) => i.nickname || i.place_name;

/** 連到登記住宿的行程，名稱和位置以住宿資料為準，改一次每天都會更新。 */
function followLodging(item: Item, stay?: Lodging): Item {
  if (!stay) return item;
  const { name, nickname, map_provider, lat, lng } = stay;
  return { ...item, place_name: name, nickname, map_provider, lat: lat ?? item.lat, lng: lng ?? item.lng };
}

function stayText(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} 小時`, m && `${m} 分鐘`].filter(Boolean).join(' ');
}

/** 飛機的交通照登記的航班時間。 */
export type TimedLeg = Transport & { fixed?: { depart: number; arrive: number } };
const timeLegs = (legs: Transport[] | undefined, flights: Flight[]): TimedLeg[] | undefined =>
  legs?.map((l) => {
    const f = l.mode === 'plane' ? flights.find((x) => x.id === l.flight_id) : undefined;
    return { ...l, fixed: f && flightClock(f) };
  });

/** 交通時間一變，目的地和後面的行程跟著移動（規則見 logic.ts 的 reflow）。 */
function useReflow(items?: Item[], legs?: TimedLeg[]) {
  const shift = useShiftTimes();
  const sent = useRef(''); // 存失敗時不要一直重送同樣的修改
  useEffect(() => {
    if (!items || !legs || shift.isPending) return;
    const changes = new Map<string, string>();
    for (const day of new Set(items.map((i) => i.day_date))) {
      for (const [id, time] of reflow(items.filter((i) => i.day_date === day), legs)) changes.set(id, time);
    }
    const key = JSON.stringify([...changes]);
    if (!changes.size || key === sent.current) return;
    sent.current = key;
    shift.mutate(changes, { onSuccess: () => (sent.current = '') });
  }, [items, legs, shift.isPending]);
}

function LegRow({ from, leg, onEdit }: { from: Item; leg: TimedLeg; onEdit: () => void }) {
  const { depart, arrive } = legTimes(from, leg);
  const [viewing, setViewing] = useState<number | null>(null);
  const photos = leg.photos ?? [];
  const shown = photos.length > 4 ? photos.slice(0, 3) : photos;
  return (
    <li className="leg">
      <span className="tick">{clock(depart)}</span>
      <span className="tick end">{clock(arrive % 1440)}</span>
      <div className="leg-card">
      <button type="button" className="leg-main" aria-label={`編輯交通：${MODES[leg.mode]} ${arrive - depart} 分鐘`} onClick={onEdit}>
        <span className="track" aria-hidden="true">
          <span className="runner">
            <Vehicle mode={leg.mode} size={48} moving />
          </span>
        </span>
        <span>
          {MODES[leg.mode]}・{stayText(arrive - depart) || '0 分鐘'}
          {leg.mode === 'plane' && !leg.fixed && <small className="hint">（航班沒有時間）</small>}
          {leg.mode !== 'plane' && !leg.auto && <small className="hint">（自己填的）</small>}
        </span>
      </button>
      {leg.tip && (
        <p className="leg-tip">
          <LineIcon name="bulb" size={18} />
          <span>{leg.tip}</span>
        </p>
      )}
      {photos.length > 0 && (
        <ul className="leg-photos" aria-label="交通照片">
          {shown.map((url, i) => (
            <li key={url}>
              <button type="button" aria-label={`看第 ${i + 1} 張照片`} onClick={() => setViewing(i)}>
                <img src={url} alt="" loading="lazy" />
              </button>
            </li>
          ))}
          {shown.length < photos.length && (
            <li>
              <button type="button" className="more" aria-label={`看全部 ${photos.length} 張照片`} onClick={() => setViewing(shown.length)}>
                +{photos.length - shown.length}
              </button>
            </li>
          )}
        </ul>
      )}
      </div>
      {viewing != null && <PhotoViewer photos={photos} start={viewing} onClose={() => setViewing(null)} />}
    </li>
  );
}

interface CardProps {
  item: Item;
  lodgings: Lodging[];
  places: TripPlace[];
  focused: boolean;
  onEdit: (item: Item) => void;
}

function ItemCard({ item, lodgings, places, focused, onEdit }: CardProps) {
  const ref = useRef<HTMLElement>(null);
  const save = useSave('itinerary_items');
  const kind = ITEM_CATEGORIES[item.category];
  const stay = lodgings.find((l) => l.id === item.lodging_id);
  // Google 只靠名稱搜尋，加上城市才不會跳到別處的同名地點
  const searchName = item.map_provider === 'google' ? `${item.place_name} ${areaName(places, posOf(item))}`.trim() : item.place_name;
  const mapName = stay ? lodgingMapName(stay) : searchName;
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focused]);

  return (
    <article ref={ref} className={`card item${focused ? ' flash' : ''}`} style={{ backgroundColor: kind.tint }}>
      <button type="button" className="item-main" aria-label={`編輯 ${titleOf(item)}`} onClick={() => onEdit(item)}>
        <span className="item-head">
          {item.photo_url ? (
            <span className="item-pic photo">
              <img src={item.photo_url} alt="" loading="lazy" />
              <span className="badge">
                <Sticker name={kind.sticker} size={30} />
              </span>
            </span>
          ) : (
            <span className="item-pic">
              <Sticker name={kind.sticker} size={48} />
              <small>{kind.label}</small>
            </span>
          )}
          <span>
            <time>{item.start_time.slice(0, 5)}</time>
            <h3>{titleOf(item)}</h3>
            {item.nickname && <span className="hint">{item.place_name}</span>}
          </span>
        </span>
        <span className="item-info">
          <span>
            <span className="label">
              <LineIcon name="note" size={18} /> 資料
            </span>
            {item.description ? <span className="text">{item.description}</span> : <span className="empty">點這裡寫下找到的資料</span>}
          </span>
          <span>
            <span className="label">
              <LineIcon name="bulb" size={18} /> Tip
            </span>
            {item.tip ? <span className="text">{item.tip}</span> : <span className="empty">寫個小提醒</span>}
          </span>
        </span>
      </button>
      <StarRating value={save.isPending ? (save.variables.rating ?? null) : item.rating} onChange={(rating) => save.mutate({ id: item.id, rating })} />
      {item.photo_credit && <p className="photo-credit" title={item.photo_credit}>照片：{item.photo_credit}</p>}
      <div className="item-foot">
        <a href={mapUrl(item.map_provider, mapName, posOf(item))} target="_blank" rel="noopener">
          <LineIcon name="pin" /> 地圖
        </a>
        <a href={item.website || `https://www.google.com/search?q=${encodeURIComponent(`${item.place_name} 官方網站`)}`} target="_blank" rel="noopener">
          <LineIcon name="globe" /> {item.website ? '官方網站' : '找官網'}
        </a>
        <span className="stay" aria-label="預計停留">
          <LineIcon name="clock" /> {stayText(item.stay_minutes) || '—'}
        </span>
      </div>
    </article>
  );
}

interface FolderProps {
  items: Item[];
  lodgings: Lodging[];
  places: TripPlace[];
  focusId: string | null;
  onEdit: (item: Item) => void;
}

function OverlapFolder({ items, lodgings, places, focusId, onEdit }: FolderProps) {
  const [open, setOpen] = useState(false);
  const hasFocus = items.some((i) => i.id === focusId);
  useEffect(() => {
    if (hasFocus) setOpen(true);
  }, [hasFocus]);
  return (
    <div className="folder">
      <button type="button" className="folder-tab" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{items.length} 個行程時間重疊</strong>
        <span>{items.map(titleOf).join('、')}</span>
        <span>{open ? '收起' : '打開'}</span>
      </button>
      {open && items.map((i) => <ItemCard key={i.id} item={i} lodgings={lodgings} places={places} focused={i.id === focusId} onEdit={onEdit} />)}
    </div>
  );
}

interface Props {
  trip: Trip;
  day: string | null; // 記在上一層，切換分頁再回來才不會跳回 Day1
  onDay: (day: string) => void;
}

export default function ItineraryTab({ trip, day: picked, onDay }: Props) {
  const { data, error } = useRows('itinerary_items', trip.id);
  const { data: lodgings = [] } = useRows('lodgings', trip.id);
  const { data: rawLegs } = useRows('transports', trip.id);
  const { data: flights } = useRows('flights', trip.id);
  const legs = useMemo(() => timeLegs(rawLegs, flights ?? []), [rawLegs, flights]);
  const days = tripDays(trip.start_date, trip.end_date);
  const [legEdit, setLegEdit] = useState<{ from: Item; to: Item; leg?: TimedLeg } | null>(null);
  useReflow(data, legs);
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [wishOpen, setWishOpen] = useState(false);
  const { data: wishes = [] } = useRows('wishes', trip.id);

  if (error) return <LoadError error={error} />;
  if (!data) return <Loading />;

  const day = picked && days.includes(picked) ? picked : days[0]; // 改過旅行日期後，原本選的日子可能已不存在
  const items = data
    .filter((i) => i.day_date === day)
    .map((i) => followLodging(i, lodgings.find((l) => l.id === i.lodging_id)))
    .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));
  const stops: Stop[] = items.flatMap((i) => {
    const pos = posOf(i);
    return pos ? [{ id: i.id, name: titleOf(i), pos }] : [];
  });
  const here = placesOn(tripPlaces(trip), day);
  const home = here.map(posOf).find(Boolean) ?? null;
  const open = (target: Item | 'new') => {
    setFocusId(null);
    setEditing(target);
  };

  return (
    <>
      <div className="overview">
        <DayMap stops={stops} center={home} />
        <WeatherStrip key={day} places={here} fallback={stops[0]?.pos ?? null} date={day} />
      </div>

      <div className="day-tabs" role="group" aria-label="選擇日期">
        {days.map((d, i) => (
          <button key={d} aria-pressed={d === day} onClick={() => onDay(d)}>
            Day{i + 1}
            <small>{dayjs(d).format('M/D')}</small>
          </button>
        ))}
      </div>

      <DayTitle key={day} trip={trip} day={day} number={days.indexOf(day) + 1} />

      {items.length ? (
        <ol className="timeline">
          {groupOverlaps(items).map((group, g, groups) => {
            const from = group[group.length - 1];
            const to = groups[g + 1]?.[0];
            const leg = to && legAfter(items, items.indexOf(from), legs ?? []);
            return (
              <Fragment key={group[0].id}>
                <li>
                  <span className="tick">{group[0].start_time.slice(0, 5)}</span>
                  {group.length === 1 ? (
                    <ItemCard item={group[0]} lodgings={lodgings} places={here} focused={group[0].id === focusId} onEdit={open} />
                  ) : (
                    <OverlapFolder items={group} lodgings={lodgings} places={here} focusId={focusId} onEdit={open} />
                  )}
                </li>
                {leg && <LegRow from={from} leg={leg} onEdit={() => setLegEdit({ from, to, leg })} />}
                {to && !leg && legs && (
                  <li className="leg-add">
                    <button type="button" aria-label={`新增交通：${titleOf(from)} 到 ${titleOf(to)}`} onClick={() => setLegEdit({ from, to })}>
                      ＋ 交通
                    </button>
                  </li>
                )}
              </Fragment>
            );
          })}
        </ol>
      ) : (
        <EmptyState sticker="run">這天還沒有行程。</EmptyState>
      )}
      <div className="add-bar">
        <button className="btn wish-btn" onClick={() => setWishOpen(true)}>
          <Sticker name="heart" size={28} /> 想去清單
          {(() => {
            const left = wishes.filter((w) => w.day_date === day && !data.some((i) => i.id === w.item_id)).length;
            return left > 0 && <span className="count" aria-label={`${left} 個還沒排`}>{left}</span>;
          })()}
        </button>
        <button className="btn primary" onClick={() => open('new')}>
          ＋ 新增行程
        </button>
      </div>

      {wishOpen && (
        <WishList
          tripId={trip.id}
          days={days}
          day={day}
          number={days.indexOf(day) + 1}
          items={items}
          center={home ?? stops[0]?.pos ?? null}
          onClose={() => setWishOpen(false)}
          onScheduled={(saved) => {
            onDay(saved.day_date);
            setFocusId(saved.id);
          }}
        />
      )}

      {editing && (
        <ItemForm
          item={editing === 'new' ? undefined : editing}
          tripId={trip.id}
          days={days}
          day={day}
          time={nextStart(items)}
          arrivesByTransport={editing !== 'new' && Boolean(legs?.some((l) => l.to_item === editing.id))}
          center={home ?? stops[0]?.pos ?? null}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            onDay(saved.day_date);
            setFocusId(saved.id);
          }}
        />
      )}
      {legEdit && <TransportForm {...legEdit} onClose={() => setLegEdit(null)} />}
    </>
  );
}
