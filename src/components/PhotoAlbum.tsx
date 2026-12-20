import { useEffect, useRef, useState } from 'react';
import { imageUrl, uploadImage } from '../lib/api';
import { shrink } from './PhotoPicker';
import { Modal } from './ui';

interface EditProps {
  tripId: string;
  label: string;
  photos: string[];
  onChange: (photos: string[]) => void;
  onBusy?: (busy: boolean) => void; // 上傳中先別讓人按儲存
}

/** 表單用：一次可以選好幾張上傳，點 × 拿掉。 */
export function PhotoAlbumField({ tripId, label, photos, onChange, onBusy }: EditProps) {
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const latest = useRef(photos);
  latest.current = photos;

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setNote('');
    onBusy?.(true);
    let failed = 0;
    const list = [...files];
    for (const [i, f] of list.entries()) {
      setBusy(list.length > 1 ? `上傳中…（${i + 1}/${list.length}）` : '上傳中…');
      try {
        const url = imageUrl(await uploadImage(tripId, await shrink(f)));
        latest.current = [...latest.current, url];
        onChange(latest.current);
      } catch {
        failed++;
      }
    }
    setBusy('');
    onBusy?.(false);
    if (failed) setNote(`有 ${failed} 張上傳失敗，請再試一次。`);
    if (file.current) file.current.value = '';
  };

  return (
    <div className="field album-field">
      <span>{label}</span>
      {photos.length > 0 && (
        <ul className="album-edit">
          {photos.map((url, i) => (
            <li key={url}>
              <img src={url} alt={`照片 ${i + 1}`} loading="lazy" />
              <button type="button" aria-label={`拿掉第 ${i + 1} 張`} onClick={() => onChange(photos.filter((p) => p !== url))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => file.current?.click()}>
          ＋ 上傳照片
        </button>
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
      </div>
      {(busy || note) && (
        <p className="hint" role="status">
          {busy || note}
        </p>
      )}
    </div>
  );
}

/** 看大圖，可以左右切換。 */
export function PhotoViewer({ photos, start, onClose }: { photos: string[]; start: number; onClose: () => void }) {
  const [at, setAt] = useState(start);
  const go = (step: number) => setAt((n) => (n + step + photos.length) % photos.length);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <Modal className="viewer" onClose={onClose}>
      <a href={photos[at]} target="_blank" rel="noopener">
        <img src={photos[at]} alt={`第 ${at + 1} 張，共 ${photos.length} 張`} />
      </a>
      {photos.length > 1 && (
        <div className="viewer-nav">
          <button type="button" className="btn small" aria-label="上一張" onClick={() => go(-1)}>
            ‹
          </button>
          <span>
            {at + 1} / {photos.length}
          </span>
          <button type="button" className="btn small" aria-label="下一張" onClick={() => go(1)}>
            ›
          </button>
        </div>
      )}
    </Modal>
  );
}
