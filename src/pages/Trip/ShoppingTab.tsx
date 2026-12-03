import { useState, type FormEvent } from 'react';
import { Doodle, type DoodleName } from '../../components/Doodle';
import { DeleteButton, EmptyState, Field, LoadError, Loading, Modal, Sticker } from '../../components/ui';
import { imageUrl, removeImage, uploadImage, useRemove, useRows, useSave, type ShoppingCategory, type ShoppingItem, type Trip } from '../../lib/api';

const KINDS: Record<string, DoodleName> = {
  美妝: 'lipstick', 衣服: 'shirt', 零食: 'candy', 鞋子: 'shoe', 藥: 'pill', 玩具: 'toy', 其他: 'paw',
};

function ItemRow({ item, onEdit }: { item: ShoppingItem; onEdit: () => void }) {
  const save = useSave('shopping_items');
  const remove = useRemove('shopping_items');
  const [showImage, setShowImage] = useState(false);
  const done = save.isPending ? Boolean(save.variables.done) : item.done; // 不等存檔完成就先打勾
  return (
    <li className={done ? 'done' : ''}>
      <div className="row between">
        <label className="check">
          <input type="checkbox" checked={done} onChange={(e) => save.mutate({ id: item.id, done: e.target.checked })} />
          <span>{item.name}</span>
        </label>
        <div className="row">
          {item.image_path && (
            <button type="button" className="btn-text" onClick={() => setShowImage(!showImage)}>
              {showImage ? '收起圖片' : '顯示圖片'}
            </button>
          )}
          <button type="button" className="btn-text" onClick={onEdit}>
            編輯
          </button>
          <DeleteButton what={item.name} onConfirm={() => remove.mutateAsync(item.id)} />
        </div>
      </div>
      {item.where_to_buy && <p className="hint">在 {item.where_to_buy} 買</p>}
      {showImage && item.image_path && <img className="photo" src={imageUrl(item.image_path)} alt={item.name} />}
    </li>
  );
}

function ItemForm({ category, item, onClose }: { category: ShoppingCategory; item?: ShoppingItem; onClose: () => void }) {
  const save = useSave('shopping_items');
  const [name, setName] = useState(item?.name ?? '');
  const [where, setWhere] = useState(item?.where_to_buy ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (file && file.size > 5 * 1024 * 1024) return setMessage('圖片超過 5MB，請換一張小一點的。');
    setBusy(true);
    setMessage('');
    try {
      const old = item?.image_path ?? null;
      const image_path = file ? await uploadImage(category.trip_id, file) : old;
      await save.mutateAsync({ id: item?.id, trip_id: category.trip_id, category_id: category.id, name, where_to_buy: where, image_path });
      if (file && old) await removeImage(old);
      onClose();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`${item ? '編輯' : '新增'}${category.kind}`} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="名稱">
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="預計在哪裡買（選填）">
          <input value={where} onChange={(e) => setWhere(e.target.value)} />
        </Field>
        <Field label={item?.image_path ? '換一張圖片（選填）' : '圖片（選填）'}>
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        {message && <p className="hint">{message}</p>}
        <button className="btn primary" disabled={busy}>
          儲存
        </button>
      </form>
    </Modal>
  );
}

export default function ShoppingTab({ trip }: { trip: Trip }) {
  const categories = useRows('shopping_categories', trip.id);
  const items = useRows('shopping_items', trip.id);
  const save = useSave('shopping_categories');
  const remove = useRemove('shopping_categories');
  const [editing, setEditing] = useState<{ category: ShoppingCategory; item?: ShoppingItem } | null>(null);

  const error = categories.error ?? items.error;
  if (error) return <LoadError error={error} />;
  if (!categories.data || !items.data) return <Loading />;
  const unused = Object.keys(KINDS).filter((k) => !categories.data.some((c) => c.kind === k));

  return (
    <>
      <header className="tab-title">
        <Sticker name="gift" size={90} />
        <h2>Shopping</h2>
        <p>想買什麼先記下來</p>
      </header>
      {unused.length > 0 && (
        <div className="chips" role="group" aria-label="新增類別">
          {unused.map((kind) => (
            <button key={kind} disabled={save.isPending} onClick={() => save.mutate({ trip_id: trip.id, kind })}>
              <Doodle name={KINDS[kind]} size={40} />＋ {kind}
            </button>
          ))}
        </div>
      )}
      {!categories.data.length && <EmptyState sticker="dance">點上面的標籤，開始列購物清單。</EmptyState>}
      {categories.data.map((c) => {
        const own = items.data.filter((i) => i.category_id === c.id);
        return (
          <section key={c.id} className="card shop">
            <header className="row between">
              <h3>
                <Doodle name={KINDS[c.kind] ?? 'paw'} size={40} /> {c.kind}
              </h3>
              <DeleteButton what={`${c.kind}（含 ${own.length} 個項目）`} onConfirm={() => remove.mutateAsync(c.id)} />
            </header>
            <ul>
              {own.map((i) => (
                <ItemRow key={i.id} item={i} onEdit={() => setEditing({ category: c, item: i })} />
              ))}
            </ul>
            <button className="btn small" onClick={() => setEditing({ category: c })}>
              ＋ 新增項目
            </button>
          </section>
        );
      })}
      {editing && <ItemForm {...editing} onClose={() => setEditing(null)} />}
    </>
  );
}
