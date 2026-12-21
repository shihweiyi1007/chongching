import { useRef, useState, type FormEvent } from 'react';
import { PhotoPicker } from '../../components/PhotoPicker';
import { PlacePicker } from '../../components/PlacePicker';
import { DaySelect, DeleteButton, Field, Modal, ProviderSelect, StarRating, Sticker } from '../../components/ui';
import { dropPhotos, useRemove, useRows, useSave, type Item, type ItemCategory, type Lodging } from '../../lib/api';
import { flightEnds } from '../../lib/logic';
import { locate, locateLodging, type LatLng, type Provider } from '../../lib/maps';
import { ITEM_CATEGORIES } from './categories';

interface Props {
  item?: Item;
  tripId: string;
  days: string[];
  day: string;
  time: string; // 新增時的預設時間
  arrivesByTransport?: boolean; // 前面有交通，開始時間會自動調整
  center: LatLng | null;
  onClose: () => void;
  onSaved: (item: Item) => void;
}

export default function ItemForm({ item, tripId, days, day: initialDay, time: initialTime, arrivesByTransport, center, onClose, onSaved }: Props) {
  const save = useSave('itinerary_items');
  const remove = useRemove('itinerary_items');
  const [website, setWebsite] = useState(item?.website ?? '');
  const [photo, setPhoto] = useState({ url: item?.photo_url ?? '', credit: item?.photo_credit ?? '' });
  const seen = useRef(new Set([photo.url])); // 這次表單出現過的照片，關掉時清掉沒用到的
  const cancel = () => {
    if (!busy) dropPhotos([...seen.current].filter((url) => url !== item?.photo_url));
    onClose();
  };
  const lodgings = useRows('lodgings', tripId).data ?? [];
  const flights = useRows('flights', tripId).data ?? [];
  const [category, setCategory] = useState<ItemCategory>(item?.category ?? 'sight');
  const [lodgingId, setLodgingId] = useState(item?.lodging_id ?? null);
  const [nickname, setNickname] = useState(item?.nickname ?? '');
  const [day, setDay] = useState(initialDay);
  const [time, setTime] = useState(item?.start_time.slice(0, 5) ?? initialTime);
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
    setLodgingId(null); // 自己改過就不再跟著登記的住宿
    setPos(null); // 舊座標屬於舊地名
    setAutoLocate(true);
  };
  const pick = (value: LatLng | null) => {
    setPos(value);
    setLodgingId(null);
    setAutoLocate(false);
  };
  const useLodging = (l: Lodging) => {
    setName(l.name);
    setNickname(l.nickname);
    setProvider(l.map_provider);
    setPos(l.lat != null && l.lng != null ? [l.lat, l.lng] : null);
    setAutoLocate(l.lat == null);
    setLodgingId(l.id);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    // 出發的機場不在旅行地點附近，所以機場不限範圍
    const near = category === 'airport' ? null : center;
    const lodging = lodgings.find((l) => l.id === lodgingId);
    let found: LatLng | null = null;
    if (autoLocate && lodging) found = await locateLodging(lodging.name, lodging.address, near);
    else if (autoLocate && (near || category === 'airport')) found = await locate(name, near);
    const at = found ?? pos;
    save.mutate(
      {
        id: item?.id, trip_id: tripId, day_date: day, start_time: time, category, lodging_id: lodgingId, nickname, place_name: name, map_provider: provider,
        lat: at?.[0] ?? null, lng: at?.[1] ?? null, stay_minutes: Number(stay), description, tip, rating, website: website.trim(), photo_url: photo.url, photo_credit: photo.credit,
      },
      {
        onSuccess: (saved) => {
          dropPhotos([...seen.current].filter((url) => url !== photo.url));
          onClose();
          onSaved(saved);
        },
        onError: () => setBusy(false),
      },
    );
  };

  return (
    <Modal title={item ? '編輯行程' : '新增行程'} onClose={cancel}>
      <form onSubmit={submit}>
        <div className="chips" role="group" aria-label="類別">
          {(Object.keys(ITEM_CATEGORIES) as ItemCategory[])
            .filter((key) => key !== 'transport' || category === 'transport') // 交通改在兩個行程之間加
            .map((key) => (
            <button type="button" key={key} aria-pressed={key === category} onClick={() => setCategory(key)}>
              <Sticker name={ITEM_CATEGORIES[key].sticker} size={40} />
              {ITEM_CATEGORIES[key].label}
            </button>
          ))}
        </div>
        {category === 'lodging' && lodgings.length > 0 && (
          <div className="field">
            <span>選已登記的住宿，或在下面自己輸入</span>
            <div className="saved" role="group" aria-label="已登記的住宿">
              {lodgings.map((l) => (
                <button type="button" key={l.id} aria-pressed={l.id === lodgingId} onClick={() => useLodging(l)}>
                  {l.nickname || l.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {category === 'airport' && flights.some((f) => flightEnds(f).length) && (
          <div className="field">
            <span>選已登記的航班，或在下面自己輸入</span>
            <div className="saved" role="group" aria-label="已登記的航班">
              {flights.flatMap(flightEnds).map((end) => (
                <button
                  type="button"
                  key={end.key}
                  onClick={() => {
                    rename(end.airport);
                    if (days.includes(end.day)) setDay(end.day);
                    if (end.time) setTime(end.time);
                  }}
                >
                  {end.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <PlacePicker name={name} value={pos} center={center} onName={rename} onProvider={setProvider} onChange={pick} />
        <Field label="暱稱（選填，會顯示在地點名稱上面）">
          <input
            placeholder="例如：大阪的家"
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setLodgingId(null);
            }}
          />
        </Field>
        <Field label="日期">
          <DaySelect days={days} value={day} onChange={setDay} />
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
        {arrivesByTransport && <p className="hint field">前面有交通，開始時間會依抵達時間自動調整。</p>}
        <Field label="資料（自己找到的介紹、營業時間、門票…）">
          <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Tip（小提醒）">
          <textarea rows={2} placeholder="例如：早點到、記得帶零錢" value={tip} onChange={(e) => setTip(e.target.value)} />
        </Field>
        <PhotoPicker tripId={tripId} name={name} pos={pos} url={photo.url} credit={photo.credit} onChange={(url, credit) => {
          seen.current.add(url);
          setPhoto({ url, credit });
        }} />
        <Field label="官方網站（選填）">
          <input type="url" inputMode="url" placeholder="https://" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </Field>
        <div className="field">
          <span>評分（去過再填）</span>
          <StarRating value={rating} onChange={setRating} />
        </div>
        {item && (
          <div className="row end field">
            <DeleteButton
              what={item.nickname || item.place_name}
              onConfirm={async () => {
                await remove.mutateAsync(item.id);
                cancel();
              }}
            />
          </div>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? '儲存中…' : '儲存'}
        </button>
      </form>
    </Modal>
  );
}
