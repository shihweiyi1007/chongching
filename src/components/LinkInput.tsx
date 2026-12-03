import { useState } from 'react';
import { expandMapLink } from '../lib/api';
import { hasLink, readMapLink, type MapLink } from '../lib/maplink';

interface Props {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  onLink: (link: MapLink) => void;
}

/** 可以打字，也可以貼地圖連結自動填入的欄位。 */
export function LinkInput({ label, required, value, onChange, onLink }: Props) {
  const [message, setMessage] = useState('');

  const read = async (text: string) => {
    setMessage('讀取連結中…');
    const link = await readMapLink(text, expandMapLink).catch(() => null);
    if (link?.name) onLink(link);
    setMessage(link?.name ? '' : '讀不到這個連結的名稱，請直接輸入。');
  };

  return (
    <label className="field">
      <span>{label}</span>
      <input
        required={required}
        placeholder="輸入名稱，或貼上地圖連結"
        value={value}
        // 有些手機鍵盤貼上時不會觸發 paste，所以輸入時也檢查
        onChange={(e) => (hasLink(e.target.value) ? read(e.target.value) : onChange(e.target.value))}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (!hasLink(text)) return;
          e.preventDefault();
          read(text);
        }}
      />
      {message && <span role="status">{message}</span>}
    </label>
  );
}
