import { useState, type FormEvent } from 'react';
import { PlacePicker } from '../../components/PlacePicker';
import { Field, Modal } from '../../components/ui';
import { useSave, type Trip } from '../../lib/api';
import { splitPlaces, tripPlaces, type TripPlace } from '../../lib/logic';
import { searchPlace, type LatLng } from '../../lib/maps';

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

/** 一格裡寫了多個地名時拆成多個地點，日期沿用原本那格。 */
function expand(place: PlaceDraft): PlaceDraft[] {
  const names = splitPlaces(place.name);
  if (names.length < 2) return [place];
  return names.map((name) => ({ ...place, name, lat: null, lng: null, key: crypto.randomUUID() }));
}

interface PlaceFieldsProps {
  place: TripPlace;
  many: boolean; // 只有一個地點時，日期就是整趟旅行，不用另外填
  start: string;
  end: string;
  onChange: (patch: Partial<TripPlace>) => void;
  onSplit: () => void;
  onRemove: () => void;
}

function PlaceFields({ place, many, start, end, onChange, onSplit, onRemove }: PlaceFieldsProps) {
  const [showMap, setShowMap] = useState(false);
  const names = splitPlaces(place.name);
  const combined = names.length > 1;
  const pos: LatLng | null = place.lat != null && place.lng != null ? [place.lat, place.lng] : null;
  return (
    <div className="place">
      <Field label="地點">
        <input
          required
          placeholder="例如：日本大阪+京都"
          value={place.name}
          onChange={(e) => onChange({ name: e.target.value, lat: null, lng: null })}
        />
      </Field>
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
      {combined && <p className="hint">會存成 {names.length} 個地點：{names.join('、')}</p>}
      <div className="row between">
        {combined ? (
          <button type="button" className="btn-text" onClick={onSplit}>
            分開設定日期和位置
          </button>
        ) : (
          <button type="button" className="btn-text" aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>
            {showMap ? '收起地圖' : '用地圖看位置'}
          </button>
        )}
        {many && (
          <button type="button" className="btn-text" onClick={onRemove}>
            移除地點
          </button>
        )}
      </div>
      {showMap && !combined && (
        <PlacePicker
          query={place.name}
          value={pos}
          center={null}
          chinaCoords={false}
          searchOnOpen
          onChange={(p) => onChange({ lat: p?.[0] ?? null, lng: p?.[1] ?? null })}
        />
      )}
    </div>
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
    (trip ? tripPlaces(trip) : [{ name: '', lat: null, lng: null, from: '', to: '' }]).map((p) => ({ ...p, key: crypto.randomUUID() })),
  );
  const many = places.length > 1;

  // 頭尾的地點跟著旅行日期一起改
  const changeStart = (value: string) => {
    setPlaces(places.map((p) => (p.from === start ? { ...p, from: value } : p)));
    setStart(value);
  };
  const changeEnd = (value: string) => {
    setPlaces(places.map((p) => (p.to === end ? { ...p, to: value } : p)));
    setEnd(value);
  };
  // 原本待到最後一天的地點，要重新填離開的日期
  const addPlace = () =>
    setPlaces([
      ...places.map((p) => (p.to === end ? { ...p, to: '' } : p)),
      { name: '', lat: null, lng: null, from: '', to: end, key: crypto.randomUUID() },
    ]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const saved: TripPlace[] = [];
      for (const { key, ...p } of places.flatMap(expand)) {
        // 沒有手動設定位置就用名稱自動找；找不到仍可儲存，只是沒有天氣
        const found = p.lat == null ? (await searchPlace(p.name).catch(() => []))[0]?.pos : undefined;
        saved.push({
          ...p,
          lat: found?.[0] ?? p.lat,
          lng: found?.[1] ?? p.lng,
          from: many ? p.from : start,
          to: many ? p.to : end,
        });
      }
      saved.sort((a, b) => a.from.localeCompare(b.from));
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

  return (
    <Modal title={trip ? '編輯旅行' : '新增旅行'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="旅行名稱">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="row">
          <Field label="出發">
            <input required type="date" value={start} onChange={(e) => changeStart(e.target.value)} />
          </Field>
          <Field label="回來">
            <input required type="date" min={start} value={end} onChange={(e) => changeEnd(e.target.value)} />
          </Field>
        </div>
        {trip && <p className="hint">縮短日期後，區間外的行程會隱藏，但不會刪除。</p>}
        {places.map((p) => (
          <PlaceFields
            key={p.key}
            place={p}
            many={many}
            start={start}
            end={end}
            onChange={(patch) => setPlaces((all) => all.map((x) => (x.key === p.key ? { ...x, ...patch } : x)))}
            onSplit={() => setPlaces(places.flatMap((x) => (x.key === p.key ? expand(x) : [x])))}
            onRemove={() => setPlaces(places.filter((x) => x.key !== p.key))}
          />
        ))}
        <button type="button" className="btn small add-place" disabled={!start || !end} onClick={addPlace}>
          ＋ 再加一個地點
        </button>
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
