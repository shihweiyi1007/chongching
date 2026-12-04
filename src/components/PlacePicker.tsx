import type { Layer } from 'leaflet';
import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, useMap, useMapEvents } from 'react-leaflet';
import { expandMapLink } from '../lib/api';
import { hasLink, readMapLink } from '../lib/maplink';
import { searchPlace, type Candidate, type LatLng, type Provider } from '../lib/maps';

/** 底圖程式比較大，需要時才下載。 */
export function BaseMap() {
  const map = useMap();
  useEffect(() => {
    let gone = false;
    let layer: Layer | undefined;
    import('../lib/basemap').then(({ addBaseMap }) => {
      if (!gone) layer = addBaseMap(map);
    });
    return () => {
      gone = true;
      layer?.remove();
    };
  }, [map]);
  return null;
}

/** 地圖放在彈窗或會改變大小的版面時，容器尺寸變了要通知 Leaflet。 */
export function KeepSized() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

function ClickToPick({ value, onPick }: { value: LatLng | null; onPick: (p: LatLng) => void }) {
  const map = useMapEvents({ click: (e) => onPick([e.latlng.lat, e.latlng.lng]) });
  const key = value?.join();
  useEffect(() => {
    if (value) map.setView(value, Math.max(map.getZoom(), 14), { animate: false });
  }, [map, key]);
  return null;
}

interface Props {
  name: string;
  value: LatLng | null;
  center: LatLng | null;
  onName: (name: string) => void;
  onProvider?: (provider: Provider) => void; // 貼上連結時，帶回是哪一家地圖
  onAddress?: (address: string) => void; // 連結裡附的地址
  onChange: (pos: LatLng | null) => void;
}

export function PlacePicker({ name, value, center, onName, onProvider, onAddress, onChange }: Props) {
  const [results, setResults] = useState<Candidate[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<string>) => {
    setResults([]);
    setMessage('');
    setBusy(true);
    try {
      setMessage(await task());
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const search = () =>
    run(async () => {
      const found = await searchPlace(name, center);
      setResults(found);
      if (!found.length) return '找不到這個名稱。換個寫法、貼上地圖連結，或直接點地圖。';
      if (found[0].unsure) return '不確定是哪一個，請從下面選。';
      onChange(found[0].pos);
      return '';
    });

  const readLink = (text: string) =>
    run(async () => {
      const link = await readMapLink(text, expandMapLink);
      if (!link) return '這不是認得的地圖連結，可以貼 Google、高德或 Naver 的。';
      onProvider?.(link.provider);
      if (link.name) onName(link.name);
      if (link.address && link.address !== link.name) onAddress?.(link.address);
      if (link.pos) onChange(link.pos);
      if (link.rough) return '連結只有大概的位置，請在地圖上點一下正確的地方。';
      if (link.pos) return '';
      return link.provider === 'naver'
        ? 'Naver 連結沒有附位置。把分享的整段文字（含店名和地址）一起貼上，或改用店名找。'
        : '這個連結沒有附位置，改用店名找，或直接點地圖。';
    });

  return (
    <fieldset className="picker">
      <legend>地點</legend>
      <div className="row">
        <input
          required
          aria-label="地名"
          placeholder="輸入地名，或貼上地圖連結"
          value={name}
          // 有些手機鍵盤貼上時不會觸發 paste，所以輸入時也檢查
          onChange={(e) => (hasLink(e.target.value) ? readLink(e.target.value) : onName(e.target.value))}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            if (!hasLink(text)) return;
            e.preventDefault();
            readLink(text);
          }}
          onKeyDown={(e) => {
            // 中文選字時的 Enter 不算
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (name.trim()) search();
          }}
        />
        <button type="button" className="btn small primary" disabled={!name.trim() || busy} onClick={search}>
          找位置
        </button>
      </div>
      <p className="hint" role="status">
        {busy ? '尋找中…' : message || (value ? '✓ 已標在地圖上，點地圖可以調整' : '支援 Google、高德、Naver 的分享連結')}
      </p>
      {/* 縮放動畫途中關掉視窗會讓 Leaflet 出錯，所以不用動畫 */}
      <MapContainer className="picker-map" zoomAnimation={false} center={value ?? center ?? [25.04, 121.56]} zoom={value ? 15 : 11}>
        <BaseMap />
        <KeepSized />
        <ClickToPick value={value} onPick={onChange} />
        {value && <CircleMarker center={value} radius={9} pathOptions={{ color: '#3b2f2a', fillColor: '#ff9a9a', fillOpacity: 1 }} />}
      </MapContainer>
      {value && (
        <button type="button" className="btn-text" onClick={() => onChange(null)}>
          不要標在地圖上
        </button>
      )}
      {(results.length > 1 || results[0]?.unsure) && (
        <>
          <p className="hint">{results[0].unsure ? '可能的地方：' : '位置不對嗎？換一個：'}</p>
          <ul className="candidates">
            {results.map((r) => (
              <li key={r.label}>
                <button type="button" aria-pressed={value?.join() === r.pos.join()} onClick={() => onChange(r.pos)}>
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </fieldset>
  );
}
