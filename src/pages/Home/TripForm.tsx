import { useState, type FormEvent } from 'react';
import { PlacePicker } from '../../components/PlacePicker';
import { Field, Modal } from '../../components/ui';
import { useSave, type Trip } from '../../lib/api';
import type { LatLng } from '../../lib/maps';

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

export default function TripForm({ trip, onClose }: { trip?: Trip; onClose: () => void }) {
  const save = useSave('trips');
  const [name, setName] = useState(trip?.name ?? '');
  const [location, setLocation] = useState(trip?.location ?? '');
  const [currency, setCurrency] = useState(trip?.currency ?? 'JPY');
  const [start, setStart] = useState(trip?.start_date ?? '');
  const [end, setEnd] = useState(trip?.end_date ?? '');
  const [pos, setPos] = useState<LatLng | null>(trip?.lat != null && trip.lng != null ? [trip.lat, trip.lng] : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: trip?.id, name, location, currency,
        start_date: start, end_date: end,
        lat: pos?.[0] ?? null, lng: pos?.[1] ?? null,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal title={trip ? '編輯旅行' : '新增旅行'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="旅行名稱">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="地點">
          <input required placeholder="例如：日本 東京" value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <div className="row">
          <Field label="出發">
            <input required type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="回來">
            <input required type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        {trip && <p className="hint">縮短日期後，區間外的行程會隱藏，但不會刪除。</p>}
        <Field label="當地幣別">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
        <PlacePicker query={location} value={pos} center={null} chinaCoords={false} onChange={setPos} />
        <button className="btn primary" disabled={save.isPending}>
          儲存
        </button>
      </form>
    </Modal>
  );
}
