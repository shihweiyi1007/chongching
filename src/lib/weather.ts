import dayjs from 'dayjs';
import type { LatLng } from './maps';

export interface Weather {
  max: number;
  min: number;
  rainChance: number | null;
  uv: number | null;
}

/** 回傳 null 表示那天還沒有預報（Open-Meteo 只提供未來 16 天）。 */
export async function getWeather([lat, lng]: LatLng, date: string): Promise<Weather | null> {
  const ahead = dayjs(date).diff(dayjs().startOf('day'), 'day');
  if (ahead > 15) return null;
  const old = ahead < -90; // 太久以前的日期只剩歷史資料，沒有降雨機率與紫外線
  const host = old ? 'archive-api.open-meteo.com/v1/archive' : 'api.open-meteo.com/v1/forecast';
  const daily = old
    ? 'temperature_2m_max,temperature_2m_min'
    : 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max';
  const res = await fetch(
    `https://${host}?latitude=${lat}&longitude=${lng}&daily=${daily}&timezone=auto&start_date=${date}&end_date=${date}`,
  );
  if (!res.ok) throw new Error(`天氣查詢失敗（${res.status}）`);
  const { daily: d } = await res.json();
  if (d?.temperature_2m_max?.[0] == null) return null;
  return {
    max: d.temperature_2m_max[0],
    min: d.temperature_2m_min[0],
    rainChance: d.precipitation_probability_max?.[0] ?? null,
    uv: d.uv_index_max?.[0] ?? null,
  };
}
