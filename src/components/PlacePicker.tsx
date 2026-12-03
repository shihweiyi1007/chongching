import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { expandMapLink } from '../lib/api';
import { readMapLink, type MapLink } from '../lib/maplink';
import { gcjToWgs, parseLatLng, searchPlace, type Candidate, type LatLng } from '../lib/maps';

export function OsmTiles() {
  return (
    <TileLayer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    />
  );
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
  query: string;
  value: LatLng | null;
  center: LatLng | null;
  onLink?: (link: MapLink) => void; // 貼上地圖連結時，一併帶回地名與地圖平台
  onChange: (pos: LatLng | null) => void;
}

export function PlacePicker({ query, value, center, onLink, onChange }: Props) {
  const [results, setResults] = useState<Candidate[]>([]);
  const [message, setMessage] = useState('');
  const [pasted, setPasted] = useState('');

  const search = async () => {
    setMessage('搜尋中…');
    setResults([]);
    try {
      const found = await searchPlace(query, center);
      setResults(found);
      if (found.length) onChange(found[0].pos);
      setMessage(found.length ? '' : '找不到這個名稱。一次只填一個地名試試，或直接點地圖上的位置。');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  /** 地圖連結或「緯度, 經度」都可以。 */
  const applyPasted = async (text: string) => {
    setResults([]);
    const typed = parseLatLng(text);
    if (typed) {
      setMessage('');
      return onChange(gcjToWgs(...typed)); // 在中國從地圖複製的座標都有偏移
    }
    setMessage('讀取連結中…');
    try {
      const link = await readMapLink(text, expandMapLink);
      if (link) onLink?.(link);
      if (link?.pos) onChange(link.pos);
      setMessage(link?.pos ? '' : '這個連結裡沒有位置，換一個連結，或用名稱找。');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <fieldset className="picker">
      <legend>地圖位置{value ? '（已設定）' : '（選填）'}</legend>
      <div className="row">
        <button type="button" className="btn small" disabled={!query.trim()} onClick={search}>
          用名稱找位置
        </button>
        {value && (
          <button type="button" className="btn-text" onClick={() => onChange(null)}>
            清除位置
          </button>
        )}
      </div>
      {message && <p className="hint">{message}</p>}
      {/* 縮放動畫途中關掉視窗會讓 Leaflet 出錯，所以不用動畫 */}
      <MapContainer className="picker-map" zoomAnimation={false} center={value ?? center ?? [25.04, 121.56]} zoom={value ? 15 : 11}>
        <OsmTiles />
        <KeepSized />
        <ClickToPick value={value} onPick={onChange} />
        {value && <CircleMarker center={value} radius={9} pathOptions={{ color: '#3b2f2a', fillColor: '#ff9a9a', fillOpacity: 1 }} />}
      </MapContainer>
      {results.length > 1 && (
        <>
          <p className="hint">位置不對嗎？換一個：</p>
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
      <div className="row paste">
        <input
          aria-label="貼上地圖連結"
          placeholder="或貼上 Google、高德、Naver 地圖連結"
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData('text');
            setPasted(text);
            applyPasted(text);
          }}
        />
        <button type="button" className="btn small" disabled={!pasted.trim()} onClick={() => applyPasted(pasted)}>
          套用
        </button>
      </div>
    </fieldset>
  );
}
