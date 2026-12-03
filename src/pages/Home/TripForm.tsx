import { useState, type FormEvent } from 'react';
import { PlacePicker } from '../../components/PlacePicker';
import { Field, Modal } from '../../components/ui';
import { expandMapLink, useSave, type Trip } from '../../lib/api';
import { splitPlaces, tripPlaces, type TripPlace } from '../../lib/logic';
import { hasLink, readMapLink } from '../../lib/maplink';
import { searchPlace, type LatLng } from '../../lib/maps';
import { DayMap } from '../Trip/DayOverview';

export const CURRENCIES: Record<string, string> = {
  TWD: '台幣', JPY: '日圓', KRW: '韓元', CNY: '人民幣', HKD: '港幣', THB: '泰銖', VND: '越南盾',
  SGD: '新加坡幣', MYR: '馬來幣', USD: '美金', EUR: '歐元', GBP: '英鎊', AUD: '澳幣',
};

export function CurrencySelect({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {Object.entries(CURRENCIES).map(([code, label]) => (
        <option key={code} value={code}>
          {label} {code}
        </option>
      ))}
    </select>
  );
}

type PlaceDraft = TripPlace & { key: string };

const posOf = (p: TripPlace): LatLng | null => (p.lat != null && p.lng != null ? [p.lat, p.lng] : null);
const firstMatch = async (name: string) => (await searchPlace(name).catch(() => []))[0]?.pos ?? null;

interface PlaceRowProps {
  place: PlaceDraft;
  number: number;
  many: boolean; // 只有一個地點時，日期就是整趟旅行，不用另外填
  start: string;
  end: string;
  onChange: (patch: Partial<TripPlace>) => void;
  onRemove: () => void;
}

function PlaceRow({ place, number, many, start, end, onChange, onRemove }: PlaceRowProps) {
  const [adjusting, setAdjusting] = useState(false);
  return (
    <li className="place">
      <div className="row between">
        <strong>
          {number}. {place.name}
        </strong>
        <button type="button" className="btn-text" aria-label={`移除 ${place.name}`} onClick={onRemove}>
          移除
        </button>
      </div>
      {many && (
        <div className="row">
          <Field label="從">
            <input required type="date" min={start} max={end} value={place.from} onChange={(e) => onChange({ from: e.target.value })} />
          </Field>
          <Field label="到">
            <input required type="date" min={place.from || start} max={end} value={place.to} onChange={(e) => onChange({ to: e.target.value })} />
          </Field>
        </div>
      )}
      {!posOf(place) && <p className="hint">找不到這個地名的位置，按下面的按鈕在地圖上點一下。</p>}
      <button type="button" className="btn-text" aria-expanded={adjusting} onClick={() => setAdjusting(!adjusting)}>
        {adjusting ? '完成' : '位置不對？'}
      </button>
      {adjusting && (
        <PlacePicker
          name={place.name}
          value={posOf(place)}
          center={null}
          onName={(value) => onChange({ name: value })}
          onChange={(p) => onChange({ lat: p?.[0] ?? null, lng: p?.[1] ?? null })}
        />
      )}
    </li>
  );
}

export default function TripForm({ trip, onClose }: { trip?: Trip; onClose: () => void }) {
  const save = useSave('trips');
  const [name, setName] = useState(trip?.name ?? '');
  const [currency, setCurrency] = useState(trip?.currency ?? 'JPY');
  const [start, setStart] = useState(trip?.start_date ?? '');
  const [end, setEnd] = useState(trip?.end_date ?? '');
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState<PlaceDraft[]>(() =>
    trip ? tripPlaces(trip).map((p) => ({ ...p, key: crypto.randomUUID() })) : [],
  );
  const [typed, setTyped] = useState('');
  const [locating, setLocating] = useState(false);

  // 頭尾的地點跟著旅行日期一起改
  const changeDates = (newStart: string, newEnd: string) => {
    const last = newEnd && newEnd >= newStart ? newEnd : newStart;
    setPlaces(places.map((p) => ({ ...p, from: p.from === start ? newStart : p.from, to: p.to === end ? last : p.to })));
    setStart(newStart);
    setEnd(last);
  };

  /** 把輸入框裡的地名變成地點，位置用名稱自動找。 */
  const locateTyped = async () => {
    const added: PlaceDraft[] = [];
    if (hasLink(typed)) {
      const link = await readMapLink(typed, expandMapLink).catch(() => null);
      if (!link?.name) return added;
      return [{ name: link.name, lat: link.pos?.[0] ?? null, lng: link.pos?.[1] ?? null, from: start, to: end, key: crypto.randomUUID() }];
    }
    for (const placeName of splitPlaces(typed)) {
      const pos = await firstMatch(placeName);
      added.push({ name: placeName, lat: pos?.[0] ?? null, lng: pos?.[1] ?? null, from: start, to: end, key: crypto.randomUUID() });
    }
    return added;
  };

  const addPlace = async () => {
    if (!typed.trim() || locating) return;
    setLocating(true);
    const added = await locateTyped();
    setPlaces((all) => [...all, ...added]);
    setTyped('');
    setLocating(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (locating) return;
    setBusy(true);
    try {
      // 打了地名但忘記按 ＋ 也算數
      const all = [...places, ...(await locateTyped())];
      const saved = all
        .map(({ key, ...p }) => (all.length > 1 ? { ...p, from: p.from || start, to: p.to || end } : { ...p, from: start, to: end }))
        .sort((a, b) => a.from.localeCompare(b.from));
      await save.mutateAsync({
        id: trip?.id, name, currency, start_date: start, end_date: end, places: saved,
        location: saved.map((p) => p.name).join('、'), lat: saved[0].lat, lng: saved[0].lng,
      });
      onClose();
    } catch {
      // 錯誤訊息由 main.tsx 的 MutationCache 統一顯示
    } finally {
      setBusy(false);
    }
  };

  const stops = places.flatMap((p) => {
    const pos = posOf(p);
    return pos ? [{ id: p.key, name: p.name, pos }] : [];
  });

  return (
    <Modal title={trip ? '編輯旅行' : '新增旅行'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="旅行名稱">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="row">
          <Field label="出發">
            <input required type="date" value={start} onChange={(e) => changeDates(e.target.value, end)} />
          </Field>
          <Field label="回來">
            <input required type="date" min={start} value={end} onChange={(e) => changeDates(start, e.target.value)} />
          </Field>
        </div>
        {trip && <p className="hint">縮短日期後，區間外的行程會隱藏，但不會刪除。</p>}
        <fieldset className="picker">
          <legend>要去哪些地方</legend>
          <ol>
            {places.map((p, i) => (
              <PlaceRow
                key={p.key}
                place={p}
                number={i + 1}
                many={places.length > 1}
                start={start}
                end={end}
                onChange={(patch) => setPlaces((all) => all.map((x) => (x.key === p.key ? { ...x, ...patch } : x)))}
                onRemove={() => setPlaces((all) => all.filter((x) => x.key !== p.key))}
              />
            ))}
          </ol>
          <div className="row">
            <input
              aria-label="地點"
              required={!places.length}
              pattern=".*\S.*"
              placeholder={places.length ? '再加一個地點' : '例如：日本 大阪'}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                // 中文選字時的 Enter 不算
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                addPlace();
              }}
            />
            <button type="button" className="btn primary plus" aria-label="加入地點" disabled={!typed.trim() || locating} onClick={addPlace}>
              {locating ? '…' : '＋'}
            </button>
          </div>
          {stops.length > 0 && <DayMap stops={stops} center={null} />}
        </fieldset>
        <Field label="當地幣別">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
        <button className="btn primary" disabled={busy}>
          {busy ? '儲存中…' : '儲存'}
        </button>
      </form>
    </Modal>
  );
}
