import { useQuery } from '@tanstack/react-query';
import { divIcon } from 'leaflet';
import { useEffect } from 'react';
import { MapContainer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import { Doodle } from '../../components/Doodle';
import { KeepSized, BaseMap } from '../../components/PlacePicker';
import { EmptyState, Sticker } from '../../components/ui';
import type { TripPlace } from '../../lib/logic';
import type { LatLng } from '../../lib/maps';
import { getWeather } from '../../lib/weather';

export interface Stop {
  id: string;
  name: string;
  pos: LatLng;
}

function FitStops({ points }: { points: LatLng[] }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    if (points.length) map.fitBounds(points, { padding: [32, 32], maxZoom: 15, animate: false });
  }, [map, key]);
  return null;
}

export function DayMap({ stops, center }: { stops: Stop[]; center: LatLng | null }) {
  const start = stops[0]?.pos ?? center;
  if (!start) {
    return (
      <div className="card day-map">
        <EmptyState sticker="walk">幫行程設定地圖位置，就會畫出今天的路線。</EmptyState>
      </div>
    );
  }
  const points = stops.map((s) => s.pos);
  // 出發那天的台灣機場離旅行地點太遠，不放進預設畫面，免得地圖縮到看不清楚
  const near = points.filter(([lat, lng]) => !center || Math.hypot(lat - center[0], lng - center[1]) < 3);
  const shown = [near, points].find((p) => p.length) ?? [start];
  return (
    <MapContainer className="card day-map" center={start} zoom={12} scrollWheelZoom={false} zoomAnimation={false}>
      <BaseMap />
      <KeepSized />
      <FitStops points={shown} />
      <Polyline positions={points} pathOptions={{ color: '#3b2f2a', weight: 3, dashArray: '6 8' }} />
      {stops.map((s, i) => (
        <Marker
          key={s.id}
          position={s.pos}
          icon={divIcon({ className: 'pin', html: String(i + 1), iconSize: [28, 28], iconAnchor: [14, 14] })}
        >
          <Popup>{s.name}</Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

const orDash = (v: number | null, unit = '') => (v == null ? '沒有資料' : `${Math.round(v)}${unit}`);

function WeatherCard({ name, pos, date }: { name: string; pos: LatLng | null; date: string }) {
  const { data, error, isPending } = useQuery({
    queryKey: ['weather', pos, date],
    queryFn: () => getWeather(pos!, date),
    enabled: pos != null,
    staleTime: 0,
  });

  let body;
  if (!pos) body = <p>找不到這個地點的位置，到「編輯」裡用地圖設定位置就能看到天氣。</p>;
  else if (isPending) body = <p>查天氣中…</p>;
  else if (error) body = <p>{error.message}</p>;
  else if (!data) body = <p>還沒有預報，出發前 16 天內再回來看。</p>;
  else {
    body = (
      <dl>
        <div>
          <dt>
            <Doodle name="thermometer" size={28} /> 氣溫
          </dt>
          <dd>
            {Math.round(data.min)}–{Math.round(data.max)}°C
          </dd>
        </div>
        <div>
          <dt>
            <Doodle name="umbrella" size={28} /> 降雨
          </dt>
          <dd>{orDash(data.rainChance, '%')}</dd>
        </div>
        <div>
          <dt>
            <Doodle name="sun" size={28} /> 紫外線
          </dt>
          <dd>{orDash(data.uv)}</dd>
        </div>
      </dl>
    );
  }
  return (
    <section className="card weather" aria-label={`${name}天氣`}>
      <Sticker name="sunny" size={72} />
      <div>
        <h3>{name}</h3>
        {body}
      </div>
    </section>
  );
}

/** 當天有多個地點時，左右滑動看各地天氣。 */
export function WeatherStrip({ places, fallback, date }: { places: TripPlace[]; fallback: LatLng | null; date: string }) {
  const many = places.length > 1;
  return (
    <div className={`weather-strip${many ? ' many' : ''}`} tabIndex={many ? 0 : undefined} role="group" aria-label="當日天氣">
      {places.map((p) => (
        <WeatherCard
          key={`${p.name}${p.from}`}
          name={p.name}
          pos={p.lat != null && p.lng != null ? [p.lat, p.lng] : many ? null : fallback}
          date={date}
        />
      ))}
    </div>
  );
}
