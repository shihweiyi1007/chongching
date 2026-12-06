import type { RoadMode } from './routes';
// 座標一律以 WGS-84 儲存（OpenStreetMap 用的座標系），只有開高德時才換成 GCJ-02。
import { searchPlace } from './placeSearch';

export { searchPlace, type Candidate } from './placeSearch';

export type Provider = 'google' | 'amap' | 'naver';
export type LatLng = [number, number];

export const PROVIDER_LABEL: Record<Provider, string> = { google: 'Google', amap: '高德', naver: 'Naver' };

function tLat(x: number, y: number) {
  let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y / 3) * Math.PI)) * 2) / 3;
  r += ((160 * Math.sin((y / 12) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
  return r;
}

function tLng(x: number, y: number) {
  let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  r += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  r += ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x / 3) * Math.PI)) * 2) / 3;
  r += ((150 * Math.sin((x / 12) * Math.PI) + 300 * Math.sin((x / 30) * Math.PI)) * 2) / 3;
  return r;
}

/** 粗略判斷是否在使用 GCJ-02 的範圍，排除日韓、東南亞與南亞。 */
function usesGcj(lat: number, lng: number) {
  if (lat < 18 || lat > 54 || lng < 73 || lng > 135.1) return false;
  if (lng > 124.5 && lat < 41) return false; // 韓國、日本
  if (lng > 119.9 && lat < 25.4) return false; // 台灣
  if (lat < 21.5 && lng < 108) return false; // 越南、寮國、泰國
  return !(lat < 27.5 && lng < 97.5); // 印度、緬甸
}

export function wgsToGcj(lat: number, lng: number): LatLng {
  if (!usesGcj(lat, lng)) return [lat, lng];
  const a = 6378245;
  const ee = 0.00669342162296594323;
  const dLat = tLat(lng - 105, lat - 35);
  const dLng = tLng(lng - 105, lat - 35);
  const rad = (lat / 180) * Math.PI;
  const magic = 1 - ee * Math.sin(rad) ** 2;
  const sq = Math.sqrt(magic);
  return [
    lat + (dLat * 180) / (((a * (1 - ee)) / (magic * sq)) * Math.PI),
    lng + (dLng * 180) / ((a / sq) * Math.cos(rad) * Math.PI),
  ];
}

// GCJ-02 沒有解析反函數，用迭代逼近，三次後誤差小於 1 公尺
export function gcjToWgs(lat: number, lng: number): LatLng {
  let wLat = lat;
  let wLng = lng;
  for (let i = 0; i < 3; i++) {
    const [gLat, gLng] = wgsToGcj(wLat, wLng);
    wLat -= gLat - lat;
    wLng -= gLng - lng;
  }
  return [wLat, wLng];
}

/** 從高德、Google 等處複製的「緯度,經度」或「經度,緯度」都接受；無法判讀時回傳 null。 */
export function parseLatLng(text: string): LatLng | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return [a, b];
  if (Math.abs(b) <= 90 && Math.abs(a) <= 180) return [b, a];
  return null;
}

export function mapUrl(provider: Provider, name: string, pos?: LatLng | null): string {
  const q = encodeURIComponent(name);
  if (provider === 'naver') return `https://map.naver.com/p/search/${q}`;
  if (provider === 'amap') {
    if (!pos) return `https://uri.amap.com/search?keyword=${q}&src=kj-trip&callnative=1`;
    const [lat, lng] = wgsToGcj(pos[0], pos[1]);
    return `https://uri.amap.com/marker?position=${lng.toFixed(6)},${lat.toFixed(6)}&name=${q}&src=kj-trip&coordinate=gaode&callnative=1`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export interface Spot {
  name: string;
  pos: LatLng | null;
}

/** 在地圖 App 裡查兩地之間的路線。Naver 只有 App 能帶入起訖點。 */
export function directionsUrl(provider: Provider, mode: RoadMode, from: Spot, to: Spot): string {
  if (provider === 'amap' && from.pos && to.pos) {
    const at = ({ name, pos }: Spot) => `${[...wgsToGcj(...pos!)].reverse().map((n) => n.toFixed(6)).join()},${encodeURIComponent(name)}`;
    const amapMode = { train: 'bus', bus: 'bus', car: 'car', walk: 'walk', bike: 'ride' }[mode];
    return `https://uri.amap.com/navigation?from=${at(from)}&to=${at(to)}&mode=${amapMode}&coordinate=gaode&src=kj-trip&callnative=1`;
  }
  if (provider === 'naver' && from.pos && to.pos) {
    const naverMode = { train: 'public', bus: 'public', car: 'car', walk: 'walk', bike: 'bicycle' }[mode];
    const q = (k: string, { name, pos }: Spot) => `${k}lat=${pos![0]}&${k}lng=${pos![1]}&${k}name=${encodeURIComponent(name)}`;
    return `nmap://route/${naverMode}?${q('s', from)}&${q('d', to)}&appname=kj-trip`;
  }
  const where = ({ name, pos }: Spot) => encodeURIComponent(pos ? pos.join() : name);
  const travelmode = { train: 'transit', bus: 'transit', car: 'driving', walk: 'walking', bike: 'bicycling' }[mode];
  return `https://www.google.com/maps/dir/?api=1&origin=${where(from)}&destination=${where(to)}&travelmode=${travelmode}`;
}

/** 存檔時自動找位置：只找 center 附近，不確定的不採用，免得「午餐」這種名稱配對到別的地方。 */
export async function locate(name: string, center: LatLng | null): Promise<LatLng | null> {
  const found = await searchPlace(name, center, center ? 1 : undefined).catch(() => []);
  return found.find((c) => !c.unsure)?.pos ?? null;
}

/** 住宿常有同名大樓，所以地址有日本郵遞區號時，只採用那一區的；名稱找不到就標在那一區。 */
export async function locateLodging(name: string, address: string, center: LatLng | null): Promise<LatLng | null> {
  const zip = address.match(/\d{3}-\d{4}/)?.[0];
  const area = zip && (await searchPlace(zip, center).catch(() => []))[0]?.pos;
  if (!area) return (await locate(name, center)) ?? (address ? locate(address, center) : null);
  const found = await searchPlace(name, area, 0.1).catch(() => []);
  return found.find((c) => Math.hypot(c.pos[0] - area[0], c.pos[1] - area[1]) < 0.015)?.pos ?? area;
}
