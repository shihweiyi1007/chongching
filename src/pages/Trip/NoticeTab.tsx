import dayjs from 'dayjs';
import { useState, type FormEvent } from 'react';
import { Doodle } from '../../components/Doodle';
import { LinkInput } from '../../components/LinkInput';
import { DeleteButton, Field, LoadError, Loading, MapLink, Modal, ProviderSelect, Sticker } from '../../components/ui';
import { useRemove, useRows, useSave, type Flight, type Lodging, type Note, type Trip } from '../../lib/api';
import type { Provider } from '../../lib/maps';

function LodgingForm({ lodging, tripId, onClose }: { lodging?: Lodging; tripId: string; onClose: () => void }) {
  const save = useSave('lodgings');
  const [name, setName] = useState(lodging?.name ?? '');
  const [address, setAddress] = useState(lodging?.address ?? '');
  const [phone, setPhone] = useState(lodging?.phone ?? '');
  const [provider, setProvider] = useState<Provider>(lodging?.map_provider ?? 'google');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ id: lodging?.id, trip_id: tripId, name, address, phone, map_provider: provider }, { onSuccess: onClose });
  };
  return (
    <Modal title="住宿" onClose={onClose}>
      <form onSubmit={submit}>
        <LinkInput
          label="名稱"
          required
          value={name}
          onChange={setName}
          onLink={(link) => {
            setName(link.name);
            setProvider(link.provider);
            if (link.address && link.address !== link.name) setAddress(link.address);
          }}
        />
        <Field label="地址">
          <input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="電話">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <ProviderSelect value={provider} onChange={setProvider} />
        <button className="btn primary" disabled={save.isPending}>
          儲存
        </button>
      </form>
    </Modal>
  );
}

type Direction = Flight['direction'];
const DIRECTION: Record<Direction, string> = { outbound: '去程', return: '回程' };

function FlightForm({ flight, direction, trip, onClose }: { flight?: Flight; direction: Direction; trip: Trip; onClose: () => void }) {
  const save = useSave('flights');
  const [no, setNo] = useState(flight?.flight_no ?? '');
  const [date, setDate] = useState(flight?.flight_date ?? (direction === 'outbound' ? trip.start_date : trip.end_date));
  const [time, setTime] = useState(flight?.flight_time?.slice(0, 5) ?? '');
  const [airport, setAirport] = useState(flight?.airport ?? '');
  const [provider, setProvider] = useState<Provider>(flight?.map_provider ?? 'google');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: flight?.id, trip_id: trip.id, direction, flight_no: no, airport, map_provider: provider,
        flight_date: date || null, flight_time: time || null,
      },
      { onSuccess: onClose },
    );
  };
  return (
    <Modal title={`${DIRECTION[direction]}航班`} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="航班">
          <input required value={no} onChange={(e) => setNo(e.target.value)} />
        </Field>
        <div className="row">
          <Field label="日期">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="時間">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        <LinkInput
          label="機場"
          value={airport}
          onChange={setAirport}
          onLink={(link) => {
            setAirport(link.name);
            setProvider(link.provider);
          }}
        />
        <ProviderSelect value={provider} onChange={setProvider} />
        <button className="btn primary" disabled={save.isPending}>
          儲存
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
  const removeLodging = useRemove('lodgings');
  const removeNote = useRemove('notes');
  const [lodging, setLodging] = useState<Lodging | 'new' | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [direction, setDirection] = useState<Direction | null>(null);

  const error = lodgings.error ?? flights.error ?? notes.error;
  if (error) return <LoadError error={error} />;
  if (!lodgings.data || !flights.data || !notes.data) return <Loading />;
  const flightOf = (d: Direction) => flights.data.find((f) => f.direction === d);

  return (
    <>
      <header className="tab-title">
        <Sticker name="alert" size={90} />
        <h2>注意!!</h2>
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
            <h4>{l.name}</h4>
            {l.address && <p>{l.address}</p>}
            {l.phone && (
              <p>
                <a href={`tel:${l.phone}`}>{l.phone}</a>
              </p>
            )}
            <div className="row">
              <MapLink provider={l.map_provider} name={l.map_provider === 'google' ? `${l.name} ${l.address}`.trim() : l.address || l.name} />
              <button className="btn-text" onClick={() => setLodging(l)}>
                編輯
              </button>
              <DeleteButton what={l.name} onConfirm={() => removeLodging.mutateAsync(l.id)} />
            </div>
          </article>
        ))}
      </section>

      <section className="notice">
        <h3>
          <Doodle name="plane" size={40} /> 機場
        </h3>
        <div className="flights">
          {(Object.keys(DIRECTION) as Direction[]).map((d) => {
            const f = flightOf(d);
            return (
              <article key={d} className="card">
                <h4>{DIRECTION[d]}</h4>
                {f && (
                  <>
                    <p>
                      <strong>{f.flight_no}</strong>
                    </p>
                    <p>
                      {f.flight_date && dayjs(f.flight_date).format('YYYY/M/D')} {f.flight_time?.slice(0, 5)}
                    </p>
                    <p>{f.airport}</p>
                  </>
                )}
                <div className="row">
                  {f?.airport && <MapLink provider={f.map_provider} name={f.airport} />}
                  <button className="btn-text" onClick={() => setDirection(d)}>
                    {f ? '編輯' : '填寫航班'}
                  </button>
                </div>
              </article>
            );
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

      {lodging && <LodgingForm lodging={lodging === 'new' ? undefined : lodging} tripId={trip.id} onClose={() => setLodging(null)} />}
      {note && <NoteEditor note={note} onClose={() => setNote(null)} />}
      {direction && <FlightForm flight={flightOf(direction)} direction={direction} trip={trip} onClose={() => setDirection(null)} />}
    </>
  );
}
