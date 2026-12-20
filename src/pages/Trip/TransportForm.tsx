import { useRef, useState, type FormEvent } from 'react';
import { Credits } from '../../components/Credits';
import { PhotoAlbumField } from '../../components/PhotoAlbum';
import { DeleteButton, Field, Modal, ProviderSelect } from '../../components/ui';
import { useRemove, useRows, useSave, type Item } from '../../lib/api';
import { ceil15, clock, flightClock, landsNextDay, legTimes } from '../../lib/logic';
import { directionsUrl, PROVIDER_LABEL, type LatLng, type Provider } from '../../lib/maps';
import { MODES, travelMinutes, type Mode } from '../../lib/routes';
import type { TimedLeg } from './ItineraryTab';
import { Vehicle } from './Vehicle';

const posOf = (i: Item): LatLng | null => (i.lat != null && i.lng != null ? [i.lat, i.lng] : null);
export const titleOf = (i: Item) => i.nickname || i.place_name;

interface Props {
  from: Item;
  to: Item;
  leg?: TimedLeg;
  onClose: () => void;
}

export default function TransportForm({ from, to, leg, onClose }: Props) {
  const save = useSave('transports');
  const remove = useRemove('transports');
  const [mode, setMode] = useState<Mode | null>(leg?.mode ?? null);
  const [minutes, setMinutes] = useState(leg ? String(leg.minutes) : '');
  const [auto, setAuto] = useState(leg?.auto ?? true);
  const [provider, setProvider] = useState<Provider>(from.map_provider);
  const [note, setNote] = useState('');
  const [tip, setTip] = useState(leg?.tip ?? '');
  const [photos, setPhotos] = useState<string[]>(leg?.photos ?? []);
  const [uploading, setUploading] = useState(false);
  const asked = useRef(0); // 連續換交通工具時，只用最後一次的結果
  const { data: flights = [] } = useRows('flights', from.trip_id);
  // 預設選當天起飛的航班
  const [flightId, setFlightId] = useState(leg?.flight_id ?? '');
  const flight = flights.find((f) => f.id === (flightId || flights.find((x) => x.flight_date === from.day_date)?.id));
  const plane = mode === 'plane';
  const fixed = plane && flight ? flightClock(flight) : undefined;

  const depart = fixed?.depart ?? legTimes(from, { from_item: from.id, to_item: to.id, minutes: 0 }).depart;
  const a = posOf(from);
  const b = posOf(to);

  const pick = async (next: Mode) => {
    setMode(next);
    if (next === 'plane') {
      asked.current++;
      return setNote('');
    }
    if (!a || !b) return setNote('兩個行程都要有地圖位置才能自動算，請用地圖查好再填。');
    const ask = ++asked.current;
    setNote('計算中…');
    const found = await travelMinutes(next, a, b, from.day_date, depart).catch(() => null);
    if (ask !== asked.current) return;
    if (found == null && next === 'bus') {
      // 很多城市（日本大部分、中國）沒有公開公車資料：用車程粗估，含走到站牌和等車
      const car = await travelMinutes('car', a, b, from.day_date, depart).catch(() => null);
      if (ask !== asked.current) return;
      if (car == null) return setNote('查不到公車的路線，請用地圖查好再填。');
      setMinutes(String(Math.round(car * 1.5 + 10)));
      setAuto(false);
      return setNote('這個城市沒有公車資料，先用車程粗估（含等車），請用地圖查一下再改。');
    }
    if (found == null) return setNote(`查不到${MODES[next]}的路線，請用地圖查好再填。`);
    setMinutes(String(found));
    setAuto(true);
    setNote(next === 'car' ? '已自動計算，不含塞車。' : '已自動計算。');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const extra = { id: leg?.id, trip_id: from.trip_id, from_item: from.id, to_item: to.id, tip: tip.trim(), photos };
    save.mutate(
      plane
        ? { ...extra, mode: 'plane', flight_id: flight!.id, minutes: fixed!.arrive - fixed!.depart, auto: true }
        : { ...extra, mode: mode!, flight_id: null, minutes: Number(minutes), auto },
      { onSuccess: onClose },
    );
  };

  const arrive = plane ? (fixed?.arrive ?? null) : minutes === '' ? null : depart + Number(minutes);
  const nextDay = plane && flight != null && landsNextDay(flight);
  const canSave = plane ? Boolean(fixed) && !nextDay : Boolean(mode);
  return (
    <Modal title="交通" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="leg-route">
          {titleOf(from)} → {titleOf(to)}
        </p>
        <div className="chips" role="group" aria-label="交通工具">
          {(Object.keys(MODES) as Mode[]).map((m) => (
            <button type="button" key={m} aria-pressed={m === mode} onClick={() => pick(m)}>
              <Vehicle mode={m} size={40} />
              {MODES[m]}
            </button>
          ))}
        </div>
        {plane && (
          <>
            {flights.length ? (
              <Field label="航班">
                <select value={flight?.id ?? ''} onChange={(e) => setFlightId(e.target.value)}>
                  {!flight && <option value="">選一個航班</option>}
                  {flights.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.flight_no} {f.flight_date ?? ''} {f.airport}→{f.arrive_airport}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <p className="hint field">還沒有登記航班。請先到「旅遊小幫手！」登記航班，填好起飛和降落時間。</p>
            )}
            {flight && !fixed && <p className="hint field">這個航班還沒填起飛或降落時間，請到「旅遊小幫手！」補上。</p>}
            {fixed && (
              <div className="row">
                <Field label="起飛">
                  <input readOnly value={clock(fixed.depart)} />
                </Field>
                <Field label="降落">
                  <input readOnly value={clock(fixed.arrive % 1440)} />
                </Field>
              </div>
            )}
            {nextDay && <p className="hint field">這班飛機隔天才降落，降落後的行程請排在隔天，這裡不用加交通。</p>}
            {fixed && !nextDay && (
              <p className="hint field">
                時間照登記的航班（當地時間），改航班時間這裡會跟著變。「{titleOf(to)}」會改成 {clock(Math.min(ceil15(fixed.arrive), 23 * 60 + 45))} 開始，後面的行程跟著移動。
              </p>
            )}
          </>
        )}
        {mode && !plane && (
          <>
            <p className="hint" role="status">
              {note}
            </p>
            <div className="row">
              <Field label="出發">
                <input readOnly value={clock(depart)} />
              </Field>
              <Field label="路上（分鐘）">
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value);
                    setAuto(false);
                  }}
                />
              </Field>
            </div>
            {arrive != null && (
              <p className="hint field">
                {clock(arrive)} 抵達，「{titleOf(to)}」會改成 {clock(Math.min(ceil15(arrive), 23 * 60 + 45))} 開始，後面的行程跟著移動。
              </p>
            )}
            <ProviderSelect value={provider} onChange={setProvider} />
            <a
              className="btn small field"
              href={directionsUrl(provider, mode, { name: titleOf(from), pos: a }, { name: titleOf(to), pos: b })}
              target="_blank"
              rel="noopener"
            >
              用{PROVIDER_LABEL[provider]}查路線
            </a>
            {provider === 'naver' && <p className="hint field">Naver 會打開手機上的 Naver 地圖 App。</p>}
          </>
        )}
        {mode && (
          <>
            <Field label="Tip（小提醒）">
              <textarea rows={2} placeholder="例如：搭 3 號出口那台、先買好 IC 卡" value={tip} onChange={(e) => setTip(e.target.value)} />
            </Field>
            <PhotoAlbumField tripId={from.trip_id} label="照片（時刻表、路線圖、車票…，可以多張）" photos={photos} onChange={setPhotos} onBusy={setUploading} />
          </>
        )}
        {leg && (
          <div className="row end field">
            <DeleteButton what="這段交通" onConfirm={() => remove.mutateAsync(leg.id)} />
          </div>
        )}
        <Credits />
        <button className="btn primary" disabled={!canSave || uploading || save.isPending}>
          儲存
        </button>
      </form>
    </Modal>
  );
}
