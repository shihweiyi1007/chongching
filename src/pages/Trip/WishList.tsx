import dayjs from 'dayjs';
import { useState, type FormEvent } from 'react';
import { LineIcon } from '../../components/LineIcon';
import { PlacePicker } from '../../components/PlacePicker';
import { DaySelect, DeleteButton, EmptyState, Field, Modal, ProviderSelect, Sticker } from '../../components/ui';
import { useRemove, useRows, useSave, type Item, type Wish, type WishKind } from '../../lib/api';
import { nextStart } from '../../lib/logic';
import { locate, mapUrl, type LatLng, type Provider } from '../../lib/maps';
import { ITEM_CATEGORIES } from './categories';

export const WISH_KINDS: WishKind[] = ['sight', 'food', 'shopping'];

const posOf = (w: Wish): LatLng | null => (w.lat != null && w.lng != null ? [w.lat, w.lng] : null);

interface Props {
  tripId: string;
  days: string[];
  day: string;
  number: number; // 第幾天
  items: Item[]; // 這天的行程
  center: LatLng | null;
  onClose: () => void;
  onScheduled: (item: Item) => void;
}

/** 某一天的想去清單：想去但還沒排時間的景點、餐廳、購物。 */
export default function WishList({ tripId, days, day, number, items, center, onClose, onScheduled }: Props) {
  const { data: all = [] } = useRows('wishes', tripId);
  const { data: allItems = [] } = useRows('itinerary_items', tripId);
  const [editing, setEditing] = useState<Wish | WishKind | null>(null);
  const [scheduling, setScheduling] = useState<Wish | null>(null);
  const wishes = all.filter((w) => w.day_date === day);
  const placed = (w: Wish) => allItems.find((i) => i.id === w.item_id);
  const left = wishes.filter((w) => !placed(w)).length;

  return (
    <Modal className="wish-modal" onClose={onClose}>
      <header className="wish-top">
        <Sticker name="heart" size={64} />
        <div>
          <h2>
            Day{number} 想去清單 <small>{dayjs(day).format('M/D')}</small>
          </h2>
          <p className="hint">{wishes.length ? `還有 ${left} 個沒排進行程` : '先把想去的地方記下來，之後再排時間。'}</p>
        </div>
      </header>

      <div className="wish-add" role="group" aria-label="新增想去的地方">
        {WISH_KINDS.map((k) => (
          <button type="button" key={k} style={{ backgroundColor: ITEM_CATEGORIES[k].tint }} onClick={() => setEditing(k)}>
            <Sticker name={ITEM_CATEGORIES[k].sticker} size={36} />＋ {ITEM_CATEGORIES[k].label}
          </button>
        ))}
      </div>

      {wishes.length === 0 ? (
        <EmptyState sticker="puzzled">這天還沒有想去的地方。</EmptyState>
      ) : (
        WISH_KINDS.map((k) => {
          const group = wishes.filter((w) => w.kind === k).sort((a, b) => Number(Boolean(placed(a))) - Number(Boolean(placed(b))));
          if (!group.length) return null;
          return (
            <section key={k} className="wish-group">
              <h3>
                <Sticker name={ITEM_CATEGORIES[k].sticker} size={30} /> {ITEM_CATEGORIES[k].label}
                <small>{group.length}</small>
              </h3>
              <ul>
                {group.map((w) => {
                  const item = placed(w);
                  return (
                    <li key={w.id} className={`wish${item ? ' placed' : ''}`} style={{ backgroundColor: item ? undefined : ITEM_CATEGORIES[k].tint }}>
                      <button type="button" className="wish-main" aria-label={`編輯 ${w.name}`} onClick={() => setEditing(w)}>
                        <strong>{w.name}</strong>
                        {w.intro ? <span className="text">{w.intro}</span> : <span className="empty">點這裡寫個簡單介紹</span>}
                      </button>
                      <div className="wish-foot">
                        <a href={mapUrl(w.map_provider, w.name, posOf(w))} target="_blank" rel="noopener">
                          <LineIcon name="pin" size={18} /> 地圖
                        </a>
                        {item ? (
                          <span className="wish-done">
                            <LineIcon name="clock" size={18} /> 已排入 {item.day_date !== day && `${dayjs(item.day_date).format('M/D')} `}
                            {item.start_time.slice(0, 5)}
                          </span>
                        ) : (
                          <button type="button" className="wish-plan" onClick={() => setScheduling(w)}>
                            <LineIcon name="clock" size={18} /> 排進行程
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {editing && (
        <WishForm
          wish={typeof editing === 'string' ? undefined : editing}
          kind={typeof editing === 'string' ? editing : editing.kind}
          tripId={tripId}
          days={days}
          day={day}
          center={center}
          onClose={() => setEditing(null)}
        />
      )}
      {scheduling && (
        <ScheduleForm
          wish={scheduling}
          time={nextStart(items)}
          onClose={() => setScheduling(null)}
          onSaved={(item) => {
            setScheduling(null);
            onClose();
            onScheduled(item);
          }}
        />
      )}
    </Modal>
  );
}

interface FormProps {
  wish?: Wish;
  kind: WishKind;
  tripId: string;
  days: string[];
  day: string;
  center: LatLng | null;
  onClose: () => void;
}

function WishForm({ wish, kind: initialKind, tripId, days, day: initialDay, center, onClose }: FormProps) {
  const save = useSave('wishes');
  const remove = useRemove('wishes');
  const [day, setDay] = useState(initialDay);
  const [kind, setKind] = useState(initialKind);
  const [name, setName] = useState(wish?.name ?? '');
  const [provider, setProvider] = useState<Provider>(wish?.map_provider ?? 'google');
  const [pos, setPos] = useState<LatLng | null>(wish ? posOf(wish) : null);
  const [autoLocate, setAutoLocate] = useState(!wish);
  const [intro, setIntro] = useState(wish?.intro ?? '');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const found = autoLocate && center ? await locate(name, center) : null;
    const at = found ?? pos;
    save.mutate(
      { id: wish?.id, trip_id: tripId, day_date: day, kind, name: name.trim(), map_provider: provider, lat: at?.[0] ?? null, lng: at?.[1] ?? null, intro: intro.trim() },
      { onSuccess: onClose, onError: () => setBusy(false) },
    );
  };

  return (
    <Modal title={wish ? '編輯想去的地方' : '新增想去的地方'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="chips" role="group" aria-label="類別">
          {WISH_KINDS.map((k) => (
            <button type="button" key={k} aria-pressed={k === kind} onClick={() => setKind(k)}>
              <Sticker name={ITEM_CATEGORIES[k].sticker} size={40} />
              {ITEM_CATEGORIES[k].label}
            </button>
          ))}
        </div>
        <PlacePicker
          name={name}
          value={pos}
          center={center}
          onName={(v) => {
            setName(v);
            setPos(null);
            setAutoLocate(true);
          }}
          onProvider={setProvider}
          onChange={(p) => {
            setPos(p);
            setAutoLocate(false);
          }}
        />
        <Field label="日期">
          <DaySelect days={days} value={day} onChange={setDay} />
        </Field>
        <ProviderSelect value={provider} onChange={setProvider} />
        <Field label="簡單介紹（選填）">
          <textarea rows={3} placeholder="例如：朋友推薦的拉麵、想買限定款" value={intro} onChange={(e) => setIntro(e.target.value)} />
        </Field>
        {wish && (
          <div className="row end field">
            <DeleteButton
              what={wish.name}
              onConfirm={async () => {
                await remove.mutateAsync(wish.id);
                onClose();
              }}
            />
          </div>
        )}
        <button className="btn primary" disabled={busy || !name.trim()}>
          {busy ? '儲存中…' : '儲存'}
        </button>
      </form>
    </Modal>
  );
}

function ScheduleForm({ wish, time: initialTime, onClose, onSaved }: { wish: Wish; time: string; onClose: () => void; onSaved: (item: Item) => void }) {
  const addItem = useSave('itinerary_items');
  const link = useSave('wishes');
  const [time, setTime] = useState(initialTime);
  const [stay, setStay] = useState('60');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const item = await addItem.mutateAsync({
        trip_id: wish.trip_id, day_date: wish.day_date, start_time: time, category: wish.kind, lodging_id: null, nickname: '',
        place_name: wish.name, map_provider: wish.map_provider, lat: wish.lat, lng: wish.lng, stay_minutes: Number(stay), description: wish.intro,
      });
      await link.mutateAsync({ id: wish.id, item_id: item.id });
      onSaved(item);
    } catch {
      setBusy(false); // 錯誤訊息由 main.tsx 統一顯示
    }
  };

  return (
    <Modal title="排進行程" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="leg-route">
          <Sticker name={ITEM_CATEGORIES[wish.kind].sticker} size={36} /> {wish.name}
        </p>
        <div className="row">
          <Field label="時間">
            <input required type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label="預計停留（分鐘）">
            <input required type="number" min="0" step="1" value={stay} onChange={(e) => setStay(e.target.value)} />
          </Field>
        </div>
        <p className="hint field">排進去後就是一般行程，可以再補資料、Tip、照片和官網。</p>
        <button className="btn primary" disabled={busy}>
          {busy ? '排入中…' : '排進行程'}
        </button>
      </form>
    </Modal>
  );
}
