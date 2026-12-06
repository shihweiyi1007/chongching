import type { LatLng } from './maps';

export type Mode = 'train' | 'bus' | 'car' | 'walk' | 'bike' | 'plane';
/** 可以用地圖查路線的交通工具（飛機的時間來自登記的航班）。 */
export type RoadMode = Exclude<Mode, 'plane'>;

export const MODES: Record<Mode, string> = { train: '火車', bus: '公車', car: '搭車', walk: '走路', bike: '腳踏車', plane: '飛機' };

const PROFILE: Partial<Record<Mode, string>> = { car: 'car', walk: 'foot', bike: 'bike' };
const TRANSIT: Partial<Record<Mode, string>> = { train: 'RAIL,SUBWAY,METRO', bus: 'BUS,COACH,TRAM' }; // 首爾的公車被標成 TRAM

/** 開放街圖的路線服務（FOSSGIS），回傳分鐘。 */
async function road(profile: string, [aLat, aLng]: LatLng, [bLat, bLng]: LatLng) {
  const res = await fetch(`https://routing.openstreetmap.de/routed-${profile}/route/v1/driving/${aLng},${aLat};${bLng},${bLat}?overview=false`);
  if (!res.ok) throw new Error(`路線查詢失敗（${res.status}）`);
  const seconds: number | undefined = (await res.json()).routes?.[0]?.duration;
  return seconds == null ? null : Math.round(seconds / 60);
}

/** 粗略時區：日韓 +9，其他照經度。 */
const offsetHours = ([lat, lng]: LatLng) => (lng > 124.5 && lat > 30 && lat < 46 ? 9 : Math.round(lng / 15));

function stamp(day: string, minutes: number, hours: number) {
  const sign = hours < 0 ? '-' : '+';
  const pad = (n: number) => String(Math.abs(n)).padStart(2, '0');
  return `${day}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00${sign}${pad(hours)}:00`;
}

/** Transitous（開放的大眾運輸路線服務），從景點走到車站的時間也算在內。回傳從出發到抵達的分鐘，含等車。 */
async function transit(modes: string, from: LatLng, to: LatLng, day: string, minutes: number) {
  const time = stamp(day, minutes, offsetHours(from));
  const res = await fetch(
    `https://api.transitous.org/api/v1/plan?fromPlace=${from.join()}&toPlace=${to.join()}&time=${encodeURIComponent(time)}` +
      `&transitModes=${modes}&maxPreTransitTime=1800&maxPostTransitTime=1800`,
  );
  if (!res.ok) throw new Error(`路線查詢失敗（${res.status}）`);
  const { itineraries = [] }: { itineraries?: { startTime: string; endTime: string }[] } = await res.json();
  const start = Date.parse(time);
  const best = Math.min(...itineraries.map((i) => (Date.parse(i.endTime) - start) / 60000));
  // 日期超出時刻表時會回傳隔天才出發的怪結果，超過 4 小時就當作查不到
  return Number.isFinite(best) && best < 240 ? Math.round(best) : null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** 從 from 到 to 要幾分鐘；查不到回傳 null。day、minutes 是出發的日期和時間（當地）。 */
export async function travelMinutes(mode: RoadMode, from: LatLng, to: LatLng, day: string, minutes: number): Promise<number | null> {
  const profile = PROFILE[mode];
  if (profile) return road(profile, from, to);
  const modes = TRANSIT[mode]!;
  const found = await transit(modes, from, to, day, minutes);
  if (found != null) return found;
  // 太久以後的時刻表常常還沒公布，改查最近一個同一天星期幾的同一時段
  const next = new Date();
  next.setUTCDate(next.getUTCDate() + ((new Date(`${day}T00:00:00Z`).getUTCDay() - next.getUTCDay() + 7) % 7 || 7));
  return iso(next) === day ? null : transit(modes, from, to, iso(next), minutes);
}
