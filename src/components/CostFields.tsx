import dayjs from 'dayjs';
import { useState } from 'react';
import { useRemove, useSave, type Expense, type Trip } from '../lib/api';
import { getRate } from '../lib/fx';
import { tripDays } from '../lib/logic';
import { CurrencySelect } from '../pages/Home/TripForm';
import { Field } from './ui';

export interface Cost {
  amount: string;
  currency: string;
  day: string;
}

const today = () => dayjs().format('YYYY-MM-DD');

/** 換算成台幣。還沒到付款日就先用今天的匯率，之後由帳本更新。 */
export async function priceInTwd(cost: Cost, old?: Expense) {
  const amount = Number(cost.amount);
  // 日期和幣別沒變就沿用原本的匯率，舊帳不會因為重新查詢而變動
  const same = old && old.spend_date === cost.day && old.currency === cost.currency;
  const rate = same ? old.rate_to_twd : (await getRate(cost.currency, cost.day)).rate;
  return {
    amount, currency: cost.currency, spend_date: cost.day,
    rate_to_twd: rate, amount_twd: amount * rate, rate_on: same ? old.rate_on : today(),
  };
}

export function CostFields({ trip, cost, required, onChange }: { trip: Trip; cost: Cost; required?: boolean; onChange: (cost: Cost) => void }) {
  const days = tripDays(trip.start_date, trip.end_date);
  const during = days.includes(cost.day);
  const before = today() < trip.start_date ? today() : dayjs(trip.start_date).subtract(1, 'day').format('YYYY-MM-DD');
  return (
    <>
      <div className="row">
        <Field label={required ? '金額' : '金額（選填）'}>
          <input
            required={required}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={cost.amount}
            onChange={(e) => onChange({ ...cost, amount: e.target.value })}
          />
        </Field>
        <Field label="幣別">
          <CurrencySelect value={cost.currency} onChange={(currency) => onChange({ ...cost, currency })} />
        </Field>
      </div>
      <div className="row">
        <Field label="付款日">
          <select value={during ? cost.day : ''} onChange={(e) => onChange({ ...cost, day: e.target.value || before })}>
            <option value="">出發前／其他</option>
            {days.map((d, i) => (
              <option key={d} value={d}>
                Day{i + 1} {dayjs(d).format('M/D')}
              </option>
            ))}
          </select>
        </Field>
        {!during && (
          <Field label="哪一天">
            <input required type="date" value={cost.day} onChange={(e) => onChange({ ...cost, day: e.target.value })} />
          </Field>
        )}
      </div>
    </>
  );
}

/** 住宿、航班表單裡的費用，存成帳本的一筆花費。 */
export function useLinkedCost(trip: Trip, old?: Expense) {
  const save = useSave('expenses');
  const remove = useRemove('expenses');
  const [cost, setCost] = useState<Cost>({
    amount: old ? String(old.amount) : '', currency: old?.currency ?? 'TWD', day: old?.spend_date ?? today(),
  });
  /** 先查好匯率，查不到就不會只存一半。回傳的函式負責寫入帳本。 */
  const prepare = async () => {
    const price = cost.amount ? await priceInTwd(cost, old) : null;
    return async (row: Pick<Expense, 'name' | 'category'> & Partial<Pick<Expense, 'lodging_id' | 'flight_id'>>) => {
      if (price) await save.mutateAsync({ id: old?.id, trip_id: trip.id, ...row, ...price });
      else if (old) await remove.mutateAsync(old.id);
    };
  };
  return { fields: <CostFields trip={trip} cost={cost} onChange={setCost} />, prepare };
}
