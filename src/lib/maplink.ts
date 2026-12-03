import { gcjToWgs, parseLatLng, searchPlace, type LatLng, type Provider } from './maps';

export interface MapLink {
  provider: Provider;
  name: string;
  pos: LatLng | null; // WGS-84
  address?: string; // 連結裡的地址文字，沒有座標時用來查位置
  near?: LatLng; // 從 Google 地點代碼推得的大概位置，通常差幾百公尺，偶爾差幾公里
  rough?: boolean; // pos 只是大概位置
}

const num = '(-?\\d+(?:\\.\\d+)?)';
const pair = (m: RegExpMatchArray | undefined | null): LatLng | null => (m ? [Number(m[1]), Number(m[2])] : null);

// Google 在中國內地用 GCJ-02，港澳則是一般座標
function googleToWgs([lat, lng]: LatLng): LatLng {
  const hkMacau = lat > 22.1 && lat < 22.5 && lng > 113.5 && lng < 114.5;
  return hkMacau ? [lat, lng] : gcjToWgs(lat, lng);
}

/** Google 地點代碼的前半段是 S2 cell 編號，可以換算成大概的經緯度。 */
export function s2ToLatLng(hex: string): LatLng {
  const id = BigInt(`0x${hex}`);
  const face = Number(id >> 61n);
  const ij = [[[0, 0], [0, 1], [1, 1], [1, 0]], [[0, 0], [1, 0], [1, 1], [0, 1]], [[1, 1], [1, 0], [0, 0], [0, 1]], [[1, 1], [0, 1], [0, 0], [1, 0]]];
  const flip = [1, 0, 0, 3];
  let orientation = face & 1;
  let i = 0;
  let j = 0;
  for (let k = 0; k < 30; k++) {
    const step = Number((id >> BigInt(59 - 2 * k)) & 3n);
    i = i * 2 + ij[orientation][step][0];
    j = j * 2 + ij[orientation][step][1];
    orientation ^= flip[step];
  }
  const project = (n: number) => {
    const s = (n + 0.5) / 2 ** 30;
    return s >= 0.5 ? (4 * s * s - 1) / 3 : (1 - 4 * (1 - s) ** 2) / 3;
  };
  const u = project(i);
  const v = project(j);
  const [x, y, z] = [[1, u, v], [-u, 1, v], [-u, -v, 1], [-1, -v, -u], [v, -1, -u], [v, u, -1]][face];
  const deg = 180 / Math.PI;
  return [Math.atan2(z, Math.hypot(x, y)) * deg, Math.atan2(y, x) * deg];
}

/** 手機分享的文字把店名和地址寫在一起，取出店名。 */
export function placeName(text: string): string {
  const afterAddress = text.match(/^〒?\d{3,}(?:-\d+)?\s*\S+\s+(.+)$/)?.[1]; // 郵遞區號 地址 店名
  if (afterAddress && !text.includes(',')) return afterAddress;
  const first = text.split(/,\s/)[0];
  return first.match(/^(\D.*?)\s+\d/)?.[1] ?? first; // 店名 2 Chome-11-6 …, 城市
}

/** 從完整的地圖網址讀出地名與座標；不是認得的地圖網址時回傳 null。 */
export function parseMapUrl(raw: string): MapLink | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const q = url.searchParams;
  const pathName = decodeURIComponent(url.pathname.match(/\/(?:place|search)\/([^/@]+)/)?.[1] ?? '').replace(/\+/g, ' ');

  if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) || url.hostname === 'maps.apple.com') {
    // !3d!4d 是地點本身，@ 只是當時的畫面中心
    const pin = pair([...raw.matchAll(new RegExp(`!3d${num}!4d${num}`, 'g'))].pop());
    const texts = ['q', 'query', 'll', 'coordinate', 'destination'].flatMap((k) => q.get(k) ?? []);
    const pos = pin ?? texts.map(parseLatLng).find(Boolean) ?? pair(raw.match(new RegExp(`@${num},${num}`)));
    const text = [pathName, q.get('name') ?? '', ...texts].find((t) => t && !parseLatLng(t)) ?? '';
    if (pos) return { provider: 'google', name: placeName(text), pos: googleToWgs(pos) };
    const code = (raw.match(/!1s0x([0-9a-f]+):0x/) ?? q.get('ftid')?.match(/^0x([0-9a-f]+):/))?.[1];
    return { provider: 'google', name: placeName(text), address: text, pos: null, near: code ? s2ToLatLng(code) : undefined };
  }

  if (/(^|\.)amap\.com$/.test(url.hostname)) {
    const [lng, lat] = (q.get('position') ?? '').split(',').map(Number); // 經度在前
    // App 分享店家是 p=編號,緯度,經度,名稱,地址；分享地圖上的一點是 q=緯度,經度,地址
    const [pLat, pLng, pName, pAddress] = q.get('p')?.split(',').slice(1) ?? q.get('q')?.split(',') ?? [];
    const pos: LatLng | null = lat ? [lat, lng] : Number(pLat) ? [Number(pLat), Number(pLng)] : null;
    return { provider: 'amap', name: q.get('name') ?? pName ?? q.get('keyword') ?? '', address: pAddress, pos: pos && gcjToWgs(...pos) };
  }

  if (/(^|\.)naver\.com$/.test(url.hostname)) {
    const pos = parseLatLng(`${q.get('lat') ?? q.get('latitude')},${q.get('lng') ?? q.get('longitude')}`);
    const name = q.get('title') ?? q.get('pinTitle') ?? (url.pathname.includes('/search/') ? pathName : '');
    return { provider: 'naver', name, pos };
  }
  return null;
}

const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|surl\.amap\.com|naver\.me)\//;

export const hasLink = (text: string) => /https?:\/\/\S{4,}/.test(text);

/** 讀取貼上的內容（可以夾帶其他文字）。expand 負責把短網址換成轉址後的網址。 */
export async function readMapLink(text: string, expand: (url: string) => Promise<string[]>): Promise<MapLink | null> {
  const url = text.match(/https?:\/\/[^\s，。、】）]+/)?.[0];
  if (!url) return null;
  const links = (SHORT.test(url) ? await expand(url) : [url]).flatMap((u) => parseMapUrl(u) ?? []);
  const link = links.find((l) => l.pos) ?? links.find((l) => l.name) ?? links[0] ?? null;
  if (!link || link.pos) return link;

  // Naver 的連結只有編號，但分享文字會附上店名和地址：「[네이버 지도] / 店名 / 地址 / 網址」
  const lines = text.slice(0, text.indexOf(url)).split('\n').map((s) => s.trim()).filter((s) => s && !/^\[.*\]$/.test(s));
  const name = link.name || lines[0] || '';
  for (const query of new Set([name, link.address ?? '', ...lines.slice(1)])) {
    if (!query) continue;
    const found = (await searchPlace(query, link.near, link.near && 0.02))[0]; // 約 2 公里內，免得配對到別處的同名店
    if (found) return { ...link, name, pos: found.pos };
  }
  return link.near ? { ...link, name, pos: link.near, rough: true } : { ...link, name };
}
