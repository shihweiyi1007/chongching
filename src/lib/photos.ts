import { TO_JA, TO_SIMPLIFIED } from './hanVariants';
import type { LatLng } from './maps';

export interface Photo {
  url: string; // 縮圖網址（約 600px 寬）
  credit: string; // 作者／授權，例如「Jane Doe・CC BY-SA 4.0」
  fromWiki: boolean; // 維基百科條目的代表照片（比附近照片準）
}

const API = 'api.php?format=json&origin=*&action=query';

async function get(host: string, params: Record<string, string | number>) {
  const res = await fetch(`https://${host}/w/${API}&${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`);
  if (!res.ok) throw new Error(`照片查詢失敗（${res.status}）`);
  return res.json();
}

const pairs = (table: string) => new Map(Array.from({ length: table.length / 2 }, (_, k) => [table[2 * k], table[2 * k + 1]]));
const JA = pairs(TO_JA);
const SIMPLE = pairs(TO_SIMPLIFIED);
const map = (s: string, m: Map<string, string>) => [...s].map((c) => m.get(c) ?? c).join('');

/** 去掉空白、括號註解和常見後綴，方便比對「大阪城」和「大坂城 (大阪)」 */
const plain = (s: string) =>
  s
    .replace(/[（(].*?[)）]/g, '')
    .replace(/[\s・·\-_]/g, '')
    .toLowerCase();

/**
 * 條目名稱和地點名稱有多像：一樣是 1，互相包含時看長度比，不像回傳 0（繁、簡、日文漢字都算）。
 * 長度差太多不算，免得「道頓堀」配到「一蘭拉麵 道頓堀店」、「大阪城公園車站」配到「大阪城」。
 */
export function nameScore(title: string, name: string) {
  const t = plain(title);
  let best = 0;
  for (const n of new Set([name, map(name, JA), map(name, SIMPLE)].map(plain))) {
    if (n.length < 2 || t.length < 2 || !(t.includes(n) || n.includes(t))) continue;
    const ratio = Math.min(n.length, t.length) / Math.max(n.length, t.length);
    if (ratio >= 0.6) best = Math.max(best, ratio);
  }
  return best;
}

export const sameName = (title: string, name: string) => nameScore(title, name) > 0;

const stripHtml = (s = '') => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

interface Info {
  thumburl: string;
  extmetadata?: Record<string, { value?: string }>;
}

function credit(info: Info) {
  const m = info.extmetadata ?? {};
  const artist = stripHtml(m.Artist?.value).slice(0, 60);
  const license = stripHtml(m.LicenseShortName?.value);
  return [artist, license].filter(Boolean).join('・') || 'Wikimedia Commons';
}

// 地圖、標誌、旗幟這類不是照片
const NOT_PHOTO = /\.(svg|png|gif|tif)$|map|logo|flag|location|diagram|plan|seal|emblem|地図|地圖/i;

/** Commons 檔案名稱 → 縮圖與作者授權 */
async function describe(files: string[]): Promise<Map<string, Info>> {
  if (!files.length) return new Map();
  const d = await get('commons.wikimedia.org', { titles: files.map((f) => `File:${f}`).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 600, iiextmetadatafilter: 'Artist|LicenseShortName' });
  const out = new Map<string, Info>();
  const norm = new Map<string, string>((d.query?.normalized ?? []).map((n: { from: string; to: string }) => [n.to, n.from]));
  for (const p of Object.values(d.query?.pages ?? {}) as { title: string; imageinfo?: Info[] }[]) {
    if (p.imageinfo?.[0]) out.set((norm.get(p.title) ?? p.title).replace(/^File:/, ''), p.imageinfo[0]);
  }
  return out;
}

/** 維基百科：座標附近、名稱相符的條目的代表照片。 */
async function wikiPhotos(name: string, [lat, lng]: LatLng): Promise<Photo[]> {
  const found = await Promise.all(
    ['zh', 'ja', 'ko', 'en'].map((lang) =>
      get(`${lang}.wikipedia.org`, { generator: 'geosearch', ggscoord: `${lat}|${lng}`, ggsradius: 1000, ggslimit: 30, prop: 'pageimages', piprop: 'name' })
        .then((d) => (Object.values(d.query?.pages ?? {}) as { title: string; index: number; pageimage?: string }[]).filter((p) => p.pageimage && sameName(p.title, name))
          .sort((a, b) => nameScore(b.title, name) - nameScore(a.title, name)))
        .catch(() => []),
    ),
  );
  const files = [...new Set(found.flat().map((p) => p.pageimage!))].filter((f) => !NOT_PHOTO.test(f)).slice(0, 4);
  const info = await describe(files);
  return files.flatMap((f) => (info.has(f) ? [{ url: info.get(f)!.thumburl, credit: credit(info.get(f)!), fromWiki: true }] : []));
}

/** Commons：座標附近別人拍的照片，可能拍到隔壁，所以只當候選讓人挑。 */
async function nearbyPhotos([lat, lng]: LatLng): Promise<Photo[]> {
  const d = await get('commons.wikimedia.org', {
    generator: 'geosearch', ggsnamespace: 6, ggscoord: `${lat}|${lng}`, ggsradius: 200, ggslimit: 12,
    prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 600, iiextmetadatafilter: 'Artist|LicenseShortName',
  });
  return (Object.values(d.query?.pages ?? {}) as { title: string; index: number; imageinfo?: Info[] }[])
    .sort((a, b) => a.index - b.index)
    .filter((p) => p.imageinfo?.[0] && !NOT_PHOTO.test(p.title))
    .map((p) => ({ url: p.imageinfo![0].thumburl, credit: credit(p.imageinfo![0]), fromWiki: false }));
}

/** 找照片候選：維基百科條目照片在前，附近照片在後，最多 8 張。 */
export async function findPhotos(name: string, pos: LatLng): Promise<Photo[]> {
  const [wiki, near] = await Promise.all([wikiPhotos(name, pos).catch(() => []), nearbyPhotos(pos).catch(() => [])]);
  const seen = new Set<string>();
  return [...wiki, ...near].filter((p) => !seen.has(p.url) && seen.add(p.url)).slice(0, 8);
}
