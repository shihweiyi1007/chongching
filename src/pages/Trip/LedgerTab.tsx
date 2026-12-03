import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState, type FormEvent } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Doodle, type DoodleName } from '../../components/Doodle';
import { DeleteButton, EmptyState, Field, LoadError, Loading, Modal, Sticker } from '../../components/ui';
import { useRemove, useRows, useSave, type Expense, type ExpenseCategory, type Trip } from '../../lib/api';
import { getRate } from '../../lib/fx';
import { totalTwd, tripDays } from '../../lib/logic';
import { CurrencySelect } from '../Home/TripForm';

const CATEGORIES: { key: ExpenseCategory; label: string; icon: DoodleName; color: string }[] = [
  { key: 'food', label: '吃飯', icon: 'bowl', color: '#2a78d6' },
  { key: 'shopping', label: 'Shopping', icon: 'bag', color: '#eb6834' },
  { key: 'transport', label: '交通', icon: 'bus', color: '#1baf7a' },
  { key: 'other', label: '其他', icon: 'paw', color: '#eda100' },
];

const twd = (n: number) => `NT$ ${Math.round(n).toLocaleString()}`;

function defaultDay(days: string[]) {
  const today = dayjs().format('YYYY-MM-DD');
  return days.includes(today) ? today : days[0];
}

function DaySelect({ days, value, onChange }: { days: string[]; value: string; onChange: (d: string) => void }) {
  return (
    <select aria-label="日期" value={value} onChange={(e) => onChange(e.target.value)}>
      {days.map((d, i) => (
        <option key={d} value={d}>
          Day{i + 1} {dayjs(d).format('M/D')}
        </option>
      ))}
    </select>
  );
}

function RateBanner({ currency, days }: { currency: string; days: string[] }) {
  const [day, setDay] = useState(defaultDay(days));
  const { data, error } = useQuery({ queryKey: ['rate', currency, day], queryFn: () => getRate(currency, day) });
  return (
    <section className="card rate">
      <DaySelect days={days} value={day} onChange={setDay} />
      <div>
        <strong>{data ? `1 ${currency} = ${data.rate.toPrecision(4)} TWD` : error ? error.message : '查匯率中…'}</strong>
        {data && !data.exact && <p className="hint">查不到這天的匯率，顯示最新的（{data.date}）</p>}
      </div>
    </section>
  );
}

function SpendPie({ expenses }: { expenses: Expense[] }) {
  const total = totalTwd(expenses);
  if (!total) return null;
  const slices = CATEGORIES.map((c) => ({ ...c, value: totalTwd(expenses.filter((e) => e.category === c.key)) }));
  return (
    <section className="card spend">
      <div className="pie">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={slices.filter((s) => s.value > 0)}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              stroke="#fffdf8"
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
            >
              {slices
                .filter((s) => s.value > 0)
                .map((s) => (
                  <Cell key={s.key} fill={s.color} />
                ))}
            </Pie>
            <Tooltip formatter={(v) => twd(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pie-total">
          <span>總花費</span>
          <strong>{twd(total)}</strong>
        </div>
      </div>
      <table>
        <tbody>
          {slices.map((s) => (
            <tr key={s.key}>
              <th scope="row">
                <i style={{ background: s.color }} />
                {s.label}
              </th>
              <td>{Math.round((s.value / total) * 100)}%</td>
              <td>{twd(s.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ExpenseForm({ expense, trip, days, onClose }: { expense?: Expense; trip: Trip; days: string[]; onClose: () => void }) {
  const save = useSave('expenses');
  const [day, setDay] = useState(expense && days.includes(expense.spend_date) ? expense.spend_date : defaultDay(days));
  const [name, setName] = useState(expense?.name ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [currency, setCurrency] = useState(expense?.currency ?? trip.currency);
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'food');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      // 日期和幣別沒變就沿用原本的匯率，舊帳不會因為重新查詢而變動
      const sameRate = expense && expense.spend_date === day && expense.currency === currency;
      const rate = sameRate ? expense.rate_to_twd : (await getRate(currency, day)).rate;
      await save.mutateAsync({
        id: expense?.id, trip_id: trip.id, spend_date: day, name, currency, category,
        amount: Number(amount), rate_to_twd: rate, amount_twd: Number(amount) * rate,
      });
      onClose();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={expense ? '編輯花費' : '新增花費'} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="chips" role="group" aria-label="類別">
          {CATEGORIES.map((c) => (
            <button type="button" key={c.key} aria-pressed={c.key === category} onClick={() => setCategory(c.key)}>
              <Doodle name={c.icon} size={40} />
              {c.label}
            </button>
          ))}
        </div>
        <Field label="日期">
          <DaySelect days={days} value={day} onChange={setDay} />
        </Field>
        <Field label="名稱">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="row">
          <Field label="金額">
            <input required type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="幣別">
            <CurrencySelect value={currency} onChange={setCurrency} />
          </Field>
        </div>
        {message && <p className="hint">{message}</p>}
        <button className="btn primary" disabled={busy}>
          儲存
        </button>
      </form>
    </Modal>
  );
}

export default function LedgerTab({ trip }: { trip: Trip }) {
  const { data, error } = useRows('expenses', trip.id);
  const remove = useRemove('expenses');
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const days = tripDays(trip.start_date, trip.end_date);

  if (error) return <LoadError error={error} />;
  if (!data) return <Loading />;
  const sorted = [...data].sort((a, b) => b.spend_date.localeCompare(a.spend_date));

  return (
    <>
      <header className="tab-title">
        <Sticker name="write" size={90} />
        <h2>帳本</h2>
        <p>國外是免錢不是免稅</p>
      </header>
      <RateBanner key={days.join()} currency={trip.currency} days={days} />
      <SpendPie expenses={data} />
      <button className="btn primary wide" onClick={() => setEditing('new')}>
        ＋ 新增花費
      </button>
      {sorted.length ? (
        <ul className="list">
          {sorted.map((e) => (
            <li key={e.id} className="card expense">
              <Doodle name={CATEGORIES.find((c) => c.key === e.category)!.icon} size={40} />
              <button type="button" className="item-main" aria-label={`編輯 ${e.name}`} onClick={() => setEditing(e)}>
                <h3>{e.name}</h3>
                <p className="hint">
                  {dayjs(e.spend_date).format('M/D')}・{e.amount.toLocaleString()} {e.currency}
                </p>
              </button>
              <div>
                <strong>{twd(e.amount_twd)}</strong>
                <DeleteButton what={e.name} onConfirm={() => remove.mutateAsync(e.id)} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState sticker="heart">還沒花錢，錢包很安全。</EmptyState>
      )}
      {editing && (
        <ExpenseForm expense={editing === 'new' ? undefined : editing} trip={trip} days={days} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
