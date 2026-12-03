import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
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
  chinaCoords: boolean; // 貼上的座標預設是否為中國地圖座標（GCJ-02）
  searchOnOpen?: boolean; // 打開時還沒有位置就直接用名稱找
  onChange: (pos: LatLng | null) => void;
}

export function PlacePicker({ query, value, center, chinaCoords, searchOnOpen, onChange }: Props) {
  const [results, setResults] = useState<Candidate[]>([]);
  const [message, setMessage] = useState('');
  const [pasted, setPasted] = useState('');
  const [gcj, setGcj] = useState(chinaCoords);
  useEffect(() => setGcj(chinaCoords), [chinaCoords]);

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

  useEffect(() => {
    if (searchOnOpen && !value && query.trim()) search();
  }, []);

  const applyPasted = () => {
    const pos = parseLatLng(pasted);
    if (!pos) return setMessage('座標格式看不懂，要填「緯度, 經度」兩個數字。');
    setMessage('');
    onChange(gcj ? gcjToWgs(...pos) : pos);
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
      <details>
        <summary>找不到？手動輸入座標</summary>
        <div className="row">
          <input aria-label="貼上座標" placeholder="緯度, 經度" value={pasted} onChange={(e) => setPasted(e.target.value)} />
          <button type="button" className="btn small" disabled={!pasted.trim()} onClick={applyPasted}>
            套用
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={gcj} onChange={(e) => setGcj(e.target.checked)} />
          這是從高德或中國境內 Google 地圖複製的座標
        </label>
      </details>
    </fieldset>
  );
}
