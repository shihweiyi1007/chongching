import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useEffect, useState, type FormEvent } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CostFields, priceInTwd, type Cost } from '../../components/CostFields';
import { Doodle, type DoodleName } from '../../components/Doodle';
import { DaySelect, DeleteButton, EmptyState, Field, LoadError, Loading, Modal, Sticker } from '../../components/ui';
import { useRemove, useRows, useSave, type Expense, type ExpenseCategory, type Trip } from '../../lib/api';
import { getRate } from '../../lib/fx';
import { totalTwd, tripDays } from '../../lib/logic';

const CATEGORIES: { key: ExpenseCategory; label: string; icon: DoodleName; color: string }[] = [
  { key: 'food', label: '吃飯', icon: 'bowl', color: '#2a78d6' },
  { key: 'shopping', label: 'Shopping', icon: 'bag', color: '#eb6834' },
  { key: 'transport', label: '交通', icon: 'bus', color: '#1baf7a' },
  { key: 'lodging', label: '住宿', icon: 'house', color: '#e87ba4' },
  { key: 'flight', label: '機票', icon: 'plane', color: '#4a3aa7' },
  { key: 'other', label: '其他', icon: 'paw', color: '#eda100' },
];

const twd = (n: number) => `NT$ ${Math.round(n).toLocaleString()}`;

function defaultDay(days: string[]) {
  const today = dayjs().format('YYYY-MM-DD');
  return days.includes(today) ? today : days[0];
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

function SpendPie({ expenses, start }: { expenses: Expense[]; start: string }) {
  const total = totalTwd(expenses);
  if (!total) return null;
  const before = totalTwd(expenses.filter((e) => e.spend_date < start));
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
      <p className="hint">
        出發前 {twd(before)}・出發後 {twd(total - before)}
      </p>
    </section>
  );
}

function ExpenseForm({ expense, trip, days, onClose }: { expense?: Expense; trip: Trip; days: string[]; onClose: () => void }) {
  const save = useSave('expenses');
  const today = dayjs().format('YYYY-MM-DD');
  const [cost, setCost] = useState<Cost>({
    amount: expense ? String(expense.amount) : '',
    currency: expense?.currency ?? trip.currency,
    day: expense?.spend_date ?? (today < trip.start_date ? today : defaultDay(days)),
  });
  const [name, setName] = useState(expense?.name ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'food');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await save.mutateAsync({ id: expense?.id, trip_id: trip.id, name, category, ...(await priceInTwd(cost, expense)) });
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
        <Field label="名稱">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <CostFields required trip={trip} cost={cost} onChange={setCost} />
        {message && <p className="hint">{message}</p>}
        <button className="btn primary" disabled={busy}>
          儲存
        </button>
      </form>
    </Modal>
  );
}

/** 當初還沒到付款日、用暫時匯率算的花費，換成現在（或付款日當天）的匯率。 */
function useFreshRates(expenses: Expense[] | undefined) {
  const save = useSave('expenses');
  useEffect(() => {
    const today = dayjs().format('YYYY-MM-DD');
    for (const e of expenses ?? []) {
      const due = e.spend_date < today ? e.spend_date : today;
      if (e.currency === 'TWD' || !e.rate_on || e.rate_on >= due) continue;
      getRate(e.currency, e.spend_date)
        .then(({ rate }) => save.mutate({ id: e.id, rate_to_twd: rate, amount_twd: e.amount * rate, rate_on: today }))
        .catch(() => {}); // 查不到就下次打開帳本再更新
    }
  }, [expenses]);
}

export default function LedgerTab({ trip }: { trip: Trip }) {
  const { data, error } = useRows('expenses', trip.id);
  const remove = useRemove('expenses');
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const days = tripDays(trip.start_date, trip.end_date);
  useFreshRates(data);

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
      <SpendPie expenses={data} start={trip.start_date} />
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
                  {e.spend_date < trip.start_date && '出發前 '}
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
