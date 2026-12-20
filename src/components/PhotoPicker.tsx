import { useRef, useState } from 'react';
import { imageUrl, uploadImage } from '../lib/api';
import type { LatLng } from '../lib/maps';
import { findPhotos, type Photo } from '../lib/photos';

/** 縮到 1200px 寬的 JPEG 再上傳，手機原圖太大。 */
export async function shrink(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1200 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // JPEG 沒有透明，去背圖的透明處要墊白底，不然會變黑
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
  return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
}

interface Props {
  tripId: string;
  name: string;
  pos: LatLng | null;
  url: string;
  credit: string;
  onChange: (url: string, credit: string) => void;
}

/** 行程照片（選填）：從維基百科找、或自己上傳。 */
export function PhotoPicker({ tripId, name, pos, url, credit, onChange }: Props) {
  const [found, setFound] = useState<Photo[] | null>(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const search = async () => {
    setBusy('找照片中…');
    setNote('');
    const photos = await findPhotos(name.trim(), pos!).catch(() => null);
    setBusy('');
    if (!photos) return setNote('現在找不到照片服務，晚點再試。');
    if (!photos.length) setNote('這附近找不到照片，可以自己上傳一張。');
    setFound(photos);
  };

  const upload = async (f?: File) => {
    if (!f) return;
    setBusy('上傳中…');
    setNote('');
    try {
      onChange(imageUrl(await uploadImage(tripId, await shrink(f))), '');
      setFound(null);
    } catch {
      setNote('上傳失敗，請換一張或晚點再試。');
    } finally {
      setBusy('');
      if (file.current) file.current.value = '';
    }
  };

  return (
    <div className="field photo-picker">
      <span>照片（選填）</span>
      {url && (
        <figure className="photo-chosen">
          <img src={url} alt="" />
          {credit && <figcaption>{credit}</figcaption>}
        </figure>
      )}
      <div className="row">
        <button type="button" className="btn small" disabled={!name.trim() || !pos || Boolean(busy)} onClick={search}>
          {url ? '換一張' : '找照片'}
        </button>
        <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => file.current?.click()}>
          上傳照片
        </button>
        {url && (
          <button type="button" className="btn-text" onClick={() => onChange('', '')}>
            不用照片
          </button>
        )}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
      </div>
      {!pos && !url && <p className="hint">先在地圖上標好位置，才能找這個地點的照片。</p>}
      {(busy || note) && (
        <p className="hint" role="status">
          {busy || note}
        </p>
      )}
      {found && found.length > 0 && (
        <>
          <p className="hint">點一張就選好了。前面標「條目」的是維基百科上這個地點的照片，後面是附近的照片，可能拍到隔壁。</p>
          <div className="photo-grid" role="group" aria-label="照片候選">
            {found.map((p) => (
              <button
                type="button"
                key={p.url}
                aria-pressed={p.url === url}
                onClick={() => {
                  onChange(p.url, p.credit);
                  setFound(null);
                }}
              >
                <img src={p.url} alt="" loading="lazy" />
                {p.fromWiki && <small>條目</small>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
