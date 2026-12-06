import { useRef, useState, type FormEvent } from 'react';
import { Credits } from '../../components/Credits';
import { DeleteButton, Field, Modal, ProviderSelect } from '../../components/ui';
import { useRemove, useSave, type Item, type Transport } from '../../lib/api';
import { ceil15, clock, legTimes } from '../../lib/logic';
import { directionsUrl, PROVIDER_LABEL, type LatLng, type Provider } from '../../lib/maps';
import { MODES, travelMinutes, type Mode } from '../../lib/routes';
import { Vehicle } from './Vehicle';

const posOf = (i: Item): LatLng | null => (i.lat != null && i.lng != null ? [i.lat, i.lng] : null);
export const titleOf = (i: Item) => i.nickname || i.place_name;

interface Props {
  from: Item;
  to: Item;
  leg?: Transport;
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
  const asked = useRef(0); // 連續換交通工具時，只用最後一次的結果

  const { depart } = legTimes(from, { from_item: from.id, to_item: to.id, minutes: 0 });
  const a = posOf(from);
  const b = posOf(to);

  const pick = async (next: Mode) => {
    setMode(next);
    if (!a || !b) return setNote('兩個行程都要有地圖位置才能自動算，請用地圖查好再填。');
    const ask = ++asked.current;
    setNote('計算中…');
    const found = await travelMinutes(next, a, b, from.day_date, depart).catch(() => null);
    if (ask !== asked.current) return;
    if (found == null) return setNote(`查不到${MODES[next]}的路線，請用地圖查好再填。`);
    setMinutes(String(found));
    setAuto(true);
    setNote(next === 'car' ? '已自動計算，不含塞車。' : '已自動計算。');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { id: leg?.id, trip_id: from.trip_id, from_item: from.id, to_item: to.id, mode: mode!, minutes: Number(minutes), auto },
      { onSuccess: onClose },
    );
  };

  const arrive = minutes === '' ? null : depart + Number(minutes);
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
        {mode && (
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
        {leg && (
          <div className="row end field">
            <DeleteButton what="這段交通" onConfirm={() => remove.mutateAsync(leg.id)} />
          </div>
        )}
        <Credits />
        <button className="btn primary" disabled={!mode || save.isPending}>
          儲存
        </button>
      </form>
    </Modal>
  );
}
