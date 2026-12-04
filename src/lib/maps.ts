// 座標一律以 WGS-84 儲存（OpenStreetMap 用的座標系），只有開高德時才換成 GCJ-02。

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

export interface Candidate {
  label: string;
  pos: LatLng;
}

/** 依序用這些文字找位置，有 center 時只找旅行地點附近，免得「午餐」這種名稱配對到世界另一邊。 */
export async function locate(queries: string[], center: LatLng | null): Promise<LatLng | null> {
  for (const query of queries) {
    const found = query && (await searchPlace(query, center, center ? 1 : undefined).catch(() => []))[0];
    if (found) return found.pos;
  }
  return null;
}

/** OpenStreetMap 地名搜尋，有給 near 時優先找那附近的；再給 within（度）就只找這個範圍內。公用服務，只在使用者操作時呼叫。 */
export async function searchPlace(query: string, near?: LatLng | null, within?: number): Promise<Candidate[]> {
  const r = within ?? 1;
  const box = near ? `&viewbox=${near[1] - r},${near[0] + r},${near[1] + r},${near[0] - r}${within ? '&bounded=1' : ''}` : '';
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=zh-TW${box}&q=${encodeURIComponent(query)}`,
  );
  if (!res.ok) throw new Error(`地點搜尋失敗（${res.status}）`);
  const rows: { display_name: string; lat: string; lon: string }[] = await res.json();
  return rows.map((r) => ({ label: r.display_name, pos: [Number(r.lat), Number(r.lon)] }));
}
