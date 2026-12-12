import dayjs from 'dayjs';
import { useState, type FormEvent } from 'react';
import { useLinkedCost } from '../../components/CostFields';
import { Doodle } from '../../components/Doodle';
import { LinkInput } from '../../components/LinkInput';
import { PlacePicker } from '../../components/PlacePicker';
import { DeleteButton, Field, LoadError, Loading, MapLink, Modal, ProviderSelect, Sticker } from '../../components/ui';
import { lodgingMapName, lookupFlight, useRemove, useRows, useSave, type Expense, type Flight, type Lodging, type Note, type Trip } from '../../lib/api';
import { airlineOf, airportName, flightSearchUrl, type FlightInfo } from '../../lib/flights';
import { FlightCard } from './FlightCard';
import { tripPlaces } from '../../lib/logic';
import { locateLodging, type LatLng, type Provider } from '../../lib/maps';

/** 送出表單：處理中先鎖住按鈕，成功就關閉，失敗留著內容並顯示原因。 */
function useSubmit(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = (task: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await task();
      onDone();
    } catch (err) {
      setMessage((err as Error).message);
      setBusy(false);
    }
  };
  return { busy, message, run };
}

interface LodgingFormProps {
  lodging?: Lodging;
  cost?: Expense;
  trip: Trip;
  onClose: () => void;
}

function LodgingForm({ lodging, cost: oldCost, trip, onClose }: LodgingFormProps) {
  const save = useSave('lodgings');
  const cost = useLinkedCost(trip, oldCost);
  const [id, setId] = useState(lodging?.id); // 住宿存好但費用沒存成功時，再按一次不會多一間
  const [nickname, setNickname] = useState(lodging?.nickname ?? '');
  const [name, setName] = useState(lodging?.name ?? '');
  const [pos, setPos] = useState<LatLng | null>(lodging?.lat != null && lodging.lng != null ? [lodging.lat, lodging.lng] : null);
  const [autoLocate, setAutoLocate] = useState(!pos);
  const [address, setAddress] = useState(lodging?.address ?? '');
  const [phone, setPhone] = useState(lodging?.phone ?? '');
  const [provider, setProvider] = useState<Provider>(lodging?.map_provider ?? 'google');
  const { busy, message, run } = useSubmit(onClose);
  const place = tripPlaces(trip).find((p) => p.lat != null && p.lng != null);
  const center: LatLng | null = place ? [place.lat!, place.lng!] : null;

  const submit = run(async () => {
    const storeCost = await cost.prepare();
    const at = (autoLocate && center && (await locateLodging(name, address, center))) || pos;
    const saved = await save.mutateAsync({
      id, trip_id: trip.id, nickname, name, address, phone, map_provider: provider, lat: at?.[0] ?? null, lng: at?.[1] ?? null,
    });
    setId(saved.id);
    await storeCost({ name: nickname || name, category: 'lodging', lodging_id: saved.id });
  });

  return (
    <Modal title="住宿" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="暱稱（選填）">
          <input placeholder="例如：大阪的家" value={nickname} onChange={(e) => setNickname(e.target.value)} />
        </Field>
        <PlacePicker
          name={name}
          value={pos}
          center={center}
          onName={(value) => {
            setName(value);
            setPos(null); // 舊座標屬於舊地名
            setAutoLocate(true);
          }}
          onProvider={setProvider}
          onAddress={setAddress}
          onChange={(value) => {
            setPos(value);
            setAutoLocate(false);
          }}
        />
        <Field label="地址">
          <input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="電話">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <ProviderSelect value={provider} onChange={setProvider} />
        {cost.fields}
        {message && <p className="hint">{message}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? '儲存中…' : '儲存'}
        </button>
      </form>
    </Modal>
  );
}

type Direction = Flight['direction'];
const DIRECTION: Record<Direction, string> = { outbound: '去程', return: '回程' };

interface FlightFormProps {
  flight?: Flight;
  cost?: Expense;
  direction: Direction;
  trip: Trip;
  onClose: () => void;
}

function FlightForm({ flight, cost: oldCost, direction, trip, onClose }: FlightFormProps) {
  const save = useSave('flights');
  const cost = useLinkedCost(trip, oldCost);
  const [id, setId] = useState(flight?.id);
  const [no, setNo] = useState(flight?.flight_no ?? '');
  const [date, setDate] = useState(flight?.flight_date ?? (direction === 'outbound' ? trip.start_date : trip.end_date));
  const [departTime, setDepartTime] = useState(flight?.flight_time?.slice(0, 5) ?? '');
  const [departAirport, setDepartAirport] = useState(flight?.airport ?? '');
  const [arriveTime, setArriveTime] = useState(flight?.arrive_time?.slice(0, 5) ?? '');
  const [arriveAirport, setArriveAirport] = useState(flight?.arrive_airport ?? '');
  const [depCode, setDepCode] = useState(flight?.dep_code ?? '');
  const [arrCode, setArrCode] = useState(flight?.arr_code ?? '');
  const [depTerminal, setDepTerminal] = useState(flight?.dep_terminal ?? '');
  const [arrTerminal, setArrTerminal] = useState(flight?.arr_terminal ?? '');
  const [airline, setAirline] = useState(flight?.airline ?? '');
  const [extras, setExtras] = useState(flight?.extras ?? '');
  const [provider, setProvider] = useState<Provider>(flight?.map_provider ?? 'google');
  const { busy, message, run } = useSubmit(onClose);
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<FlightInfo[]>([]);
  const [lookupNote, setLookupNote] = useState('');

  const fill = (f: FlightInfo) => {
    setFound([]);
    setDepartAirport(airportName(f.dep));
    setArriveAirport(airportName(f.arr));
    setDepCode(f.dep);
    setArrCode(f.arr);
    setDepartTime(f.dep_time ?? '');
    setArriveTime(f.arr_time ?? '');
    setLookupNote(f.estimated ? '已用這班飛機今天的班表填入，請對照機票確認，空的時間要自己填。' : '已填入表定時間，請對照機票確認。');
  };
  const lookup = async () => {
    setLooking(true);
    setFound([]);
    setLookupNote('');
    try {
      const flights = await lookupFlight(no, date);
      if (flights.length === 1) fill(flights[0]);
      else if (flights.length) setFound(flights);
      else setLookupNote('查不到這班。確認編號和日期，或用 Google 查再自己填。');
    } catch {
      setLookupNote('現在查不了航班，晚點再試，或用 Google 查再自己填。');
    } finally {
      setLooking(false);
    }
  };

  const submit = run(async () => {
    const storeCost = await cost.prepare();
    const saved = await save.mutateAsync({
      id, trip_id: trip.id, direction, flight_no: no, flight_date: date || null, map_provider: provider,
      flight_time: departTime || null, airport: departAirport, arrive_time: arriveTime || null, arrive_airport: arriveAirport,
      dep_code: depCode.trim().toUpperCase(), arr_code: arrCode.trim().toUpperCase(), dep_terminal: depTerminal.trim(), arr_terminal: arrTerminal.trim(),
      airline: airline.trim(), extras: extras.trim(),
    });
    setId(saved.id);
    await storeCost({ name: `${DIRECTION[direction]}機票 ${no}`, category: 'flight', flight_id: saved.id });
  });

  return (
    <Modal title={`${DIRECTION[direction]}航班`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="row">
          <Field label="航班編號">
            <input required placeholder="例如：BR198" value={no} onChange={(e) => setNo(e.target.value)} />
          </Field>
          <Field label="日期">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div className="row lookup">
          <button type="button" className="btn small" disabled={!no.trim() || !date || looking} onClick={lookup}>
            {looking ? '查詢中…' : '自動帶入資料'}
          </button>
          {no.trim() && (
            <a className="btn-text" href={flightSearchUrl(no, date)} target="_blank" rel="noopener">
              用 Google 查
            </a>
          )}
        </div>
        {found.length > 0 && (
          <div className="field saved" role="group" aria-label="選擇航段">
            {found.map((f) => (
              <button type="button" key={f.dep + f.arr + f.dep_time} onClick={() => fill(f)}>
                {airportName(f.dep)} → {airportName(f.arr)}
              </button>
            ))}
          </div>
        )}
        {lookupNote && (
          <p className="hint field" role="status">
            {lookupNote}
          </p>
        )}
        <div className="row">
          <Field label="起飛時間">
            <input type="time" value={departTime} onChange={(e) => setDepartTime(e.target.value)} />
          </Field>
          <Field label="降落時間">
            <input type="time" value={arriveTime} onChange={(e) => setArriveTime(e.target.value)} />
          </Field>
        </div>
        <LinkInput
          label="起飛機場"
          value={departAirport}
          onChange={setDepartAirport}
          onLink={(link) => {
            setDepartAirport(link.name);
            setProvider(link.provider);
          }}
        />
        <LinkInput
          label="降落機場"
          value={arriveAirport}
          onChange={setArriveAirport}
          onLink={(link) => {
            setArriveAirport(link.name);
            setProvider(link.provider);
          }}
        />
        <div className="row">
          <Field label="起飛機場代碼">
            <input placeholder="例如：TPE" maxLength={3} value={depCode} onChange={(e) => setDepCode(e.target.value)} />
          </Field>
          <Field label="起飛航廈">
            <input placeholder="例如：第二航廈" value={depTerminal} onChange={(e) => setDepTerminal(e.target.value)} />
          </Field>
        </div>
        <div className="row">
          <Field label="降落機場代碼">
            <input placeholder="例如：KIX" maxLength={3} value={arrCode} onChange={(e) => setArrCode(e.target.value)} />
          </Field>
          <Field label="降落航廈">
            <input placeholder="例如：第一航廈" value={arrTerminal} onChange={(e) => setArrTerminal(e.target.value)} />
          </Field>
        </div>
        <Field label="航空公司">
          <input placeholder={airlineOf(no) || '例如：長榮航空'} value={airline} onChange={(e) => setAirline(e.target.value)} />
        </Field>
        <Field label="其他資訊（一行一項，會變成小標籤）">
          <textarea rows={3} placeholder={'06:20 二航櫃檯集合\n座位 12C\n託運 20kg'} value={extras} onChange={(e) => setExtras(e.target.value)} />
        </Field>
        <ProviderSelect value={provider} onChange={setProvider} />
        {cost.fields}
        <p className="hint">來回票只要在其中一程填總金額。</p>
        {message && <p className="hint">{message}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? '儲存中…' : '儲存'}
        </button>
      </form>
    </Modal>
  );
}

function NoteForm({ tripId }: { tripId: string }) {
  const save = useSave('notes');
  const [content, setContent] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ trip_id: tripId, content }, { onSuccess: () => setContent('') });
  };
  return (
    <form className="row" onSubmit={submit}>
      <input required aria-label="新的注意事項" placeholder="例如：護照要帶！" value={content} onChange={(e) => setContent(e.target.value)} />
      <button className="btn primary small" disabled={save.isPending}>
        新增
      </button>
    </form>
  );
}

function NoteEditor({ note, onClose }: { note: Note; onClose: () => void }) {
  const save = useSave('notes');
  const [content, setContent] = useState(note.content);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ id: note.id, content }, { onSuccess: onClose });
  };
  return (
    <Modal title="編輯注意事項" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="內容">
          <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} />
        </Field>
        <button className="btn primary" disabled={save.isPending}>
          儲存
        </button>
      </form>
    </Modal>
  );
}

export default function NoticeTab({ trip }: { trip: Trip }) {
  const lodgings = useRows('lodgings', trip.id);
  const flights = useRows('flights', trip.id);
  const notes = useRows('notes', trip.id);
  const expenses = useRows('expenses', trip.id);
  const removeLodging = useRemove('lodgings');
  const removeNote = useRemove('notes');
  const [lodging, setLodging] = useState<Lodging | 'new' | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [direction, setDirection] = useState<Direction | null>(null);

  const error = lodgings.error ?? flights.error ?? notes.error ?? expenses.error;
  if (error) return <LoadError error={error} />;
  if (!lodgings.data || !flights.data || !notes.data || !expenses.data) return <Loading />;
  const flightOf = (d: Direction) => flights.data.find((f) => f.direction === d);

  const costOf = (key: 'lodging_id' | 'flight_id', id?: string) => (id ? expenses.data.find((e) => e[key] === id) : undefined);
  const price = (e?: Expense) => e && <p className="hint">{`${e.amount.toLocaleString()} ${e.currency}・${dayjs(e.spend_date).format('YYYY/M/D')} 付款`}</p>;
  const lodgingRow = lodging && lodging !== 'new' ? lodging : undefined;

  return (
    <>
      <header className="tab-title">
        <Sticker name="alert" size={90} />
        <h2>旅遊小幫手！</h2>
      </header>

      <section className="notice">
        <header className="row between">
          <h3>
            <Sticker name="bed" size={48} /> 住宿
          </h3>
          <button className="btn small" onClick={() => setLodging('new')}>
            ＋ 新增住宿
          </button>
        </header>
        {lodgings.data.map((l) => (
          <article key={l.id} className="card">
            <h4>{l.nickname || l.name}</h4>
            {l.nickname && <p className="hint">{l.name}</p>}
            {l.address && <p>{l.address}</p>}
            {l.phone && (
              <p>
                <a href={`tel:${l.phone}`}>{l.phone}</a>
              </p>
            )}
            {price(costOf('lodging_id', l.id))}
            <div className="row">
              <MapLink provider={l.map_provider} name={lodgingMapName(l)} />
              <button className="btn-text" onClick={() => setLodging(l)}>
                編輯
              </button>
              <DeleteButton what={l.nickname || l.name} onConfirm={() => removeLodging.mutateAsync(l.id)} />
            </div>
          </article>
        ))}
      </section>

      <section className="notice">
        <h3>
          <Doodle name="plane" size={40} /> 航班
        </h3>
        <div className="flights">
          {(Object.keys(DIRECTION) as Direction[]).map((d) => {
            const f = flightOf(d);
            return <FlightCard key={d} direction={d} flight={f} cost={costOf('flight_id', f?.id)} onEdit={() => setDirection(d)} />;
          })}
        </div>
      </section>

      <section className="notice">
        <h3>
          <Doodle name="paw" size={40} /> 注意事項
        </h3>
        <NoteForm tripId={trip.id} />
        <ul className="notes">
          {notes.data.map((n) => (
            <li key={n.id}>
              <p>{n.content}</p>
              <button type="button" className="btn-text" onClick={() => setNote(n)}>
                編輯
              </button>
              <DeleteButton what={n.content} onConfirm={() => removeNote.mutateAsync(n.id)} />
            </li>
          ))}
        </ul>
      </section>

      {lodging && <LodgingForm lodging={lodgingRow} cost={costOf('lodging_id', lodgingRow?.id)} trip={trip} onClose={() => setLodging(null)} />}
      {note && <NoteEditor note={note} onClose={() => setNote(null)} />}
      {direction && <FlightForm flight={flightOf(direction)} cost={costOf('flight_id', flightOf(direction)?.id)} direction={direction} trip={trip} onClose={() => setDirection(null)} />}
    </>
  );
}
