import { useState, type FormEvent } from 'react';
import { PlacePicker } from '../../components/PlacePicker';
import { Field, Modal, ProviderSelect, StarRating } from '../../components/ui';
import { useSave, type Item } from '../../lib/api';
import type { MapLink } from '../../lib/maplink';
import { searchPlace, type LatLng, type Provider } from '../../lib/maps';

interface Props {
  item?: Item;
  tripId: string;
  day: string;
  center: LatLng | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}

export default function ItemForm({ item, tripId, day, center, onClose, onSaved }: Props) {
  const save = useSave('itinerary_items');
  const [time, setTime] = useState(item?.start_time.slice(0, 5) ?? '09:00');
  const [name, setName] = useState(item?.place_name ?? '');
  const [provider, setProvider] = useState<Provider>(item?.map_provider ?? 'google');
  const [pos, setPos] = useState<LatLng | null>(item?.lat != null && item.lng != null ? [item.lat, item.lng] : null);
  const [autoLocate, setAutoLocate] = useState(!item); // 新增或改名後，儲存時用名稱找位置
  const [busy, setBusy] = useState(false);
  const [stay, setStay] = useState(String(item?.stay_minutes ?? 60));
  const [description, setDescription] = useState(item?.description ?? '');
  const [tip, setTip] = useState(item?.tip ?? '');
  const [rating, setRating] = useState(item?.rating ?? null);

  const rename = (value: string) => {
    setName(value);
    setPos(null); // 舊座標屬於舊地名
    setAutoLocate(true);
  };
  const pick = (value: LatLng | null) => {
    setPos(value);
    setAutoLocate(false);
  };

  const readLink = (link: MapLink) => {
    setProvider(link.provider);
    if (!name.trim()) setName(link.name);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    // 只找旅行地點附近，免得「午餐」這種名稱配對到世界另一邊
    const found = autoLocate && center ? (await searchPlace(name, center, true).catch(() => []))[0]?.pos : undefined;
    const at = found ?? pos;
    save.mutate(
      {
        id: item?.id, trip_id: tripId, day_date: day, start_time: time, place_name: name, map_provider: provider,
        lat: at?.[0] ?? null, lng: at?.[1] ?? null, stay_minutes: Number(stay), description, tip, rating,
      },
      {
        onSuccess: (saved) => {
          onClose();
          onSaved(saved.id);
        },
        onError: () => setBusy(false),
      },
    );
  };

  return (
    <Modal title={item ? '編輯行程' : '新增行程'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="地名">
          <input required value={name} onChange={(e) => rename(e.target.value)} />
        </Field>
        <div className="row">
          <Field label="時間">
            <input required type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label="預計停留（分鐘）">
            <input required type="number" min="0" step="1" value={stay} onChange={(e) => setStay(e.target.value)} />
          </Field>
        </div>
        <ProviderSelect value={provider} onChange={setProvider} />
        <PlacePicker query={name} value={pos} center={center} onLink={readLink} onChange={pick} />
        <Field label="來這裡做什麼">
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Tip（選填）">
          <input value={tip} onChange={(e) => setTip(e.target.value)} />
        </Field>
        <div className="field">
          <span>評分（去過再填）</span>
          <StarRating value={rating} onChange={setRating} />
        </div>
        <button className="btn primary" disabled={busy}>
          {busy ? '儲存中…' : '儲存'}
        </button>
      </form>
    </Modal>
  );
}
