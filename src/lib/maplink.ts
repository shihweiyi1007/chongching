import { gcjToWgs, parseLatLng, searchPlace, type LatLng, type Provider } from './maps';

export interface MapLink {
  provider: Provider;
  name: string;
  pos: LatLng | null; // WGS-84
}

const num = '(-?\\d+(?:\\.\\d+)?)';
const pair = (m: RegExpMatchArray | undefined | null): LatLng | null => (m ? [Number(m[1]), Number(m[2])] : null);

// Google 在中國內地用 GCJ-02，港澳則是一般座標
function googleToWgs([lat, lng]: LatLng): LatLng {
  const hkMacau = lat > 22.1 && lat < 22.5 && lng > 113.5 && lng < 114.5;
  return hkMacau ? [lat, lng] : gcjToWgs(lat, lng);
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
    const name = [pathName, q.get('name') ?? '', ...texts].find((t) => t && !parseLatLng(t)) ?? '';
    return { provider: 'google', name, pos: pos ? googleToWgs(pos) : null };
  }

  if (/(^|\.)amap\.com$/.test(url.hostname)) {
    const [lng, lat] = (q.get('position') ?? '').split(',').map(Number); // 經度在前
    const [, pLat, pLng, pName] = (q.get('p') ?? '').split(','); // App 分享：編號,緯度,經度,名稱,地址
    const pos: LatLng | null = lat ? [lat, lng] : Number(pLat) ? [Number(pLat), Number(pLng)] : null;
    return { provider: 'amap', name: q.get('name') ?? pName ?? q.get('keyword') ?? '', pos: pos && gcjToWgs(...pos) };
  }

  if (/(^|\.)naver\.com$/.test(url.hostname)) {
    const pos = parseLatLng(`${q.get('lat') ?? q.get('latitude')},${q.get('lng') ?? q.get('longitude')}`);
    const name = q.get('title') ?? q.get('pinTitle') ?? (url.pathname.includes('/search/') ? pathName : '');
    return { provider: 'naver', name, pos };
  }
  return null;
}

const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|surl\.amap\.com|naver\.me)\//;

/** 讀取貼上的內容（可以夾帶其他文字）。expand 負責把短網址換成轉址後的網址。 */
export async function readMapLink(text: string, expand: (url: string) => Promise<string[]>): Promise<MapLink | null> {
  const url = text.match(/https?:\/\/[^\s，。、】）]+/)?.[0];
  if (!url) return null;
  const links = (SHORT.test(url) ? await expand(url) : [url]).flatMap((u) => parseMapUrl(u) ?? []);
  const link = links.find((l) => l.pos) ?? links.find((l) => l.name) ?? null;
  if (!link || link.pos || !link.name) return link;
  return { ...link, pos: (await searchPlace(link.name))[0]?.pos ?? null }; // 連結只有地名時用名稱找
}
