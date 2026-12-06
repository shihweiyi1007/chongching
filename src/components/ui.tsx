import dayjs from 'dayjs';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { PROVIDER_LABEL, mapUrl, type LatLng, type Provider } from '../lib/maps';

// 貼圖放在 public/stickers/：<名稱>.png 是靜態圖，<名稱>.webp 是動圖，要換圖直接換檔案
export type StickerName =
  | 'cheer' | 'dance' | 'wave' | 'hug' | 'heart' | 'sleep'
  | 'alert' | 'cry' | 'sulk' | 'walk' | 'run' | 'sunny'
  | 'write' | 'gift' | 'bed' | 'puzzled' | 'thumbs' | 'backpack'
  | 'waiter' | 'dash' | 'bench';

/** 預設 60px 以上用動圖，小圖示和開了「減少動態效果」的裝置用靜態圖。 */
export function Sticker({ name, size = 96, animated = size >= 60 }: { name: StickerName; size?: number; animated?: boolean }) {
  const file = `${import.meta.env.BASE_URL}stickers/${name}`;
  return (
    <picture>
      <source srcSet={`${file}.png`} media="(prefers-reduced-motion: reduce)" />
      <img className="sticker" src={`${file}.${animated ? 'webp' : 'png'}`} width={size} height={size} alt="" />
    </picture>
  );
}

export function EmptyState({ sticker, children }: { sticker: StickerName; children: ReactNode }) {
  return (
    <div className="empty">
      <Sticker name={sticker} size={120} />
      <p>{children}</p>
    </div>
  );
}

export const Loading = () => <EmptyState sticker="run">小狗正在跑過來…</EmptyState>;

export function LoadError({ error }: { error: Error }) {
  return <EmptyState sticker="cry">資料讀取失敗：{error.message}</EmptyState>;
}

interface ModalProps {
  title?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ title, className = '', onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // 要比裡面的地圖先執行，地圖才量得到尺寸
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`modal ${className}`} onClose={onClose}>
      <button type="button" className="modal-close" aria-label="關閉" onClick={onClose}>
        ×
      </button>
      {title && <h2>{title}</h2>}
      {children}
    </dialog>
  );
}

export function DeleteButton({ what, onConfirm }: { what: string; onConfirm: () => Promise<unknown> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setAsking(false);
    } catch {
      // 錯誤訊息由 main.tsx 的 MutationCache 統一顯示
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="btn-text" onClick={() => setAsking(true)}>
        刪除
      </button>
      {asking && (
        <Modal onClose={() => setAsking(false)}>
          <EmptyState sticker="cry">確定要刪除「{what}」嗎？刪掉就找不回來了。</EmptyState>
          <div className="row end">
            <button type="button" className="btn" onClick={() => setAsking(false)}>
              先不要
            </button>
            <button type="button" className="btn danger" disabled={busy} onClick={confirm}>
              刪除
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function DaySelect({ days, value, onChange }: { days: string[]; value: string; onChange: (d: string) => void }) {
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

export function StarRating({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="stars" role="group" aria-label="評分">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          className={value != null && n <= value ? 'on' : ''}
          aria-label={`${n} 顆星`}
          aria-pressed={value === n}
          onClick={() => onChange(value === n ? null : n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function ProviderSelect({ value, onChange }: { value: Provider; onChange: (p: Provider) => void }) {
  return (
    <div className="field">
      <span>用哪個地圖開啟</span>
      <div className="segment" role="group" aria-label="用哪個地圖開啟">
        {(Object.keys(PROVIDER_LABEL) as Provider[]).map((p) => (
          <button type="button" key={p} aria-pressed={p === value} onClick={() => onChange(p)}>
            {PROVIDER_LABEL[p]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MapLink({ provider, name, pos }: { provider: Provider; name: string; pos?: LatLng | null }) {
  return (
    <a className="btn small" href={mapUrl(provider, name, pos)} target="_blank" rel="noopener">
      用{PROVIDER_LABEL[provider]}開啟
    </a>
  );
}
