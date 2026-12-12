import { useState, type FormEvent } from 'react';
import { Doodle } from '../../components/Doodle';
import { DeleteButton, EmptyState, Field, LoadError, Loading, Modal, Sticker } from '../../components/ui';
import { useRemove, useRows, useSave, type Note, type Trip } from '../../lib/api';

function AddForm({ tripId }: { tripId: string }) {
  const save = useSave('notes');
  const [content, setContent] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    save.mutate({ trip_id: tripId, content: content.trim(), done: false }, { onSuccess: () => setContent('') });
  };
  return (
    <form className="todo-add" onSubmit={submit}>
      <input required aria-label="新的待辦事項" placeholder="例如：換日圓、買網卡" value={content} onChange={(e) => setContent(e.target.value)} />
      <button className="btn primary" disabled={save.isPending}>
        ＋ 新增
      </button>
    </form>
  );
}

function Editor({ note, onClose }: { note: Note; onClose: () => void }) {
  const save = useSave('notes');
  const remove = useRemove('notes');
  const [content, setContent] = useState(note.content);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ id: note.id, content: content.trim() }, { onSuccess: onClose });
  };
  return (
    <Modal title="編輯待辦" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="內容">
          <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} />
        </Field>
        <div className="row end field">
          <DeleteButton
            what={note.content}
            onConfirm={async () => {
              await remove.mutateAsync(note.id);
              onClose();
            }}
          />
        </div>
        <button className="btn primary" disabled={save.isPending}>
          儲存
        </button>
      </form>
    </Modal>
  );
}

function Row({ note, onEdit }: { note: Note; onEdit: () => void }) {
  const save = useSave('notes');
  // 按下去馬上打勾，不用等存好
  const done = save.isPending ? Boolean(save.variables.done) : note.done;
  return (
    <li className={`todo${done ? ' done' : ''}`}>
      <button type="button" className="todo-check" role="checkbox" aria-checked={done} aria-label={note.content} onClick={() => save.mutate({ id: note.id, done: !done })}>
        {done && <Doodle name="paw" size={30} />}
      </button>
      <button type="button" className="todo-text" aria-label={`編輯：${note.content}`} onClick={onEdit}>
        {note.content}
      </button>
    </li>
  );
}

/** 待辦清單：新增、打勾、點文字編輯或刪除。沒做完的排前面。 */
export default function TodoTab({ trip }: { trip: Trip }) {
  const { data, error } = useRows('notes', trip.id);
  const [editing, setEditing] = useState<Note | null>(null);
  if (error) return <LoadError error={error} />;
  if (!data) return <Loading />;
  const left = data.filter((n) => !n.done);
  const finished = data.filter((n) => n.done);
  const percent = data.length ? Math.round((finished.length / data.length) * 100) : 0;

  return (
    <>
      <header className="tab-title">
        <Sticker name={data.length && !left.length ? 'cheer' : 'write'} size={90} />
        <h2>待辦清單</h2>
        {data.length > 0 && (
          <p>
            完成 {finished.length} / {data.length}
          </p>
        )}
      </header>
      {data.length > 0 && (
        <div className="todo-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="完成進度">
          <span style={{ width: `${percent}%` }} />
        </div>
      )}
      <AddForm tripId={trip.id} />
      {!data.length && <EmptyState sticker="puzzled">還沒有待辦事項，出發前要準備的東西都可以寫在這裡。</EmptyState>}
      {data.length > 0 && !left.length && <p className="todo-all">全部完成！可以安心出發了 ✿</p>}
      <ul className="todo-list">
        {left.map((n) => (
          <Row key={n.id} note={n} onEdit={() => setEditing(n)} />
        ))}
      </ul>
      {finished.length > 0 && (
        <>
          <h3 className="todo-heading">已完成</h3>
          <ul className="todo-list">
            {finished.map((n) => (
              <Row key={n.id} note={n} onEdit={() => setEditing(n)} />
            ))}
          </ul>
        </>
      )}
      {editing && <Editor note={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
