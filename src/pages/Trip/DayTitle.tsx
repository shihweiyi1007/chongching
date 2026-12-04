import { useState, type FormEvent } from 'react';
import { useSave, type Trip } from '../../lib/api';

/** 當天的小標題，例如「DAY 1 抵達日本🎉」。 */
export default function DayTitle({ trip, day, number }: { trip: Trip; day: string; number: number }) {
  const save = useSave('trips');
  const title = trip.day_titles?.[day] ?? '';
  const [draft, setDraft] = useState<string | null>(null);

  if (draft == null) {
    return (
      <button type="button" className="day-title" onClick={() => setDraft(title)}>
        <strong>DAY {number}</strong> {title || <span className="hint">＋ 幫這天取個名字</span>}
      </button>
    );
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { [day]: _, ...others } = trip.day_titles ?? {};
    const day_titles = draft.trim() ? { ...others, [day]: draft.trim() } : others;
    save.mutate({ id: trip.id, day_titles }, { onSuccess: () => setDraft(null) });
  };
  return (
    <form className="row day-title" onSubmit={submit}>
      <input autoFocus aria-label="當天的小標題" placeholder="例如：抵達日本🎉" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="btn primary small" disabled={save.isPending}>
        儲存
      </button>
    </form>
  );
}
