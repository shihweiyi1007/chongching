// 地點搜尋：把台灣人的寫法換成當地寫法，分別問 Nominatim 和 Photon（都是 OpenStreetMap 資料），核對名稱後才採用。
import { TO_JA, TO_SIMPLIFIED } from './hanVariants';
import type { LatLng } from './maps';

export interface Candidate {
  label: string;
  pos: LatLng;
  unsure?: true; // 同名分店分不出來，或只有大概位置：可以列給使用者選，不要自動採用
}

const pairs = (s: string) => new Map(Array.from({ length: s.length / 2 }, (_, i) => [s[i * 2], s[i * 2 + 1]] as const));
const toJaChar = pairs(TO_JA);
const toSimplified = pairs(TO_SIMPLIFIED);
const fromJaChar = new Map([...toJaChar].map(([a, b]) => [b, a]));
const swap = (s: string, table: Map<string, string>) => [...s].map((c) => table.get(c) ?? c).join('');

/** 比對用：繁體、簡體、日文漢字、全形半形、大小寫都變成同一種寫法。 */
const fold = (s: string) => swap(swap(s.normalize('NFKC').toLowerCase().replace(/ô/g, 'o'), fromJaChar), toSimplified);

// 台灣常用的名稱 = 英文 = 日文。地圖上多半只有後面兩種寫法。
const WORDS: [RegExp, string, string][] = `
三井花園=Mitsui Garden=三井ガーデン
格蘭比亞|格蘭維亞|格蘭威亞=Granvia=グランヴィア
大和 ?ROYNET|大和魯內|大和羅伊內特=Daiwa Roynet=ダイワロイネット
APA|阿帕=APA=アパ
蒙特利|蒙特雷=Monterey=モントレ
格拉斯米爾|格拉斯密爾=Grasmere=グラスミア
十字(?=大?[飯酒]店)=Cross=クロス
(南海)?瑞士(?=大?[飯酒]店)=Swissotel=スイス
東橫 ?INN|東橫(?=大?[飯酒]店)=Toyoko Inn=東横イン
DORMY INN|多米(?=大?[飯酒]店)=Dormy Inn=ドーミーイン
VIA INN|維亞(?=大?[飯酒]店)=Via Inn=ヴィアイン
里士滿|里奇蒙|里士満=Richmond=リッチモンド
威斯汀=Westin=ウェスティン
萬豪=Marriott=マリオット
萬怡=Courtyard=コートヤード
希爾頓=Hilton=ヒルトン
麗思卡爾頓|麗池卡登=Ritz-Carlton=リッツ・カールトン
瑞吉=St. Regis=セントレジス
洲際=InterContinental=インターコンチネンタル
假日(?=大?[飯酒]店)=Holiday Inn=ホリデイ・イン
喜來登=Sheraton=シェラトン
凱悅=Hyatt=ハイアット
康萊德|康拉德=Conrad=コンラッド
四季(?=大?[飯酒]店)=Four Seasons=フォーシーズンズ
新大谷=New Otani=ニューオータニ
帝國(?=大?[飯酒]店)=Imperial=帝国
麗嘉皇家=Rihga Royal=リーガロイヤル
華盛頓=Washington=ワシントン
格拉斯麗|格蘭斯麗=Gracery=グレイスリー
超級(?=大?[飯酒]店)=Super=スーパー
光芒=Candeo=カンデオ
美居=Mercure=メルキュール
諾富特=Novotel=ノボテル
宜必思=ibis=イビス
太陽道|燦路都=Sunroute=サンルート
樂天=Lotte=ロッテ
新羅=Shilla=新羅
相鐵 ?FRESA INN|相鐵弗雷薩=Fresa Inn=相鉄フレッサイン
串炸=Kushikatsu=串かつ
達摩=Daruma=だるま
紀念=Memorial=記念
蟹道樂=Kani Doraku=かに道楽
勝藏|名代豬排=Katsukura=かつくら
壽司郎=Sushiro=スシロー
藏壽司=Kura Sushi=くら寿司
敘敘苑=Jojoen=叙々苑
唐吉訶德=Don Quijote=ドン・キホーテ
星巴克=Starbucks=スターバックス
麥當勞=McDonald's=マクドナルド
藍瓶=Blue Bottle=ブルーボトル
松本清=Matsumoto Kiyoshi=マツモトキヨシ
寶可夢中心=Pokemon Center=ポケモンセンター
HARUKAS=Harukas=ハルカス
環球影城=Universal Studios=ユニバーサル・スタジオ
藍天大廈=Sky Building=スカイビル
拉麵=Ramen=ラーメン
章魚燒=Takoyaki=たこ焼き
大阪燒|御好燒=Okonomiyaki=お好み焼き
炸豬排|豬排=Tonkatsu=とんかつ
難波=Namba=なんば
大?[飯酒]店=Hotel=ホテル
國際機場|機場=Airport=空港
站前=Ekimae=駅前
車站|站=Station=駅
PREMIUM=Premium=プレミアム
文化村=Culture Village=文化村
世界塔=World Tower=ワールドタワー
塔=Tower=塔
首爾=Seoul=ソウル
釜山=Busan=釜山
明洞=Myeongdong=明洞
弘大=Hongdae=弘大
甘川洞=Gamcheon=甘川洞
海雲台=Haeundae=海雲台
廣安里=Gwangalli=広安里
江南=Gangnam=江南
仁寺洞=Insadong=仁寺洞
梨泰院=Itaewon=梨泰院
聖水洞=Seongsu=聖水洞
汝矣島=Yeouido=汝矣島
濟州=Jeju=済州
東大門=Dongdaemun=東大門
大阪=Osaka=大阪
京都=Kyoto=京都
神戶=Kobe=神戸
奈良=Nara=奈良
東京=Tokyo=東京
之=no=の`
  .trim()
  .split('\n')
  .map((line) => {
    const [, zh, en, ja] = line.match(/^(.*)=(.*)=(.*)$/)!;
    return [new RegExp(zh, 'gi'), en, ja];
  });

// 在韓國找的時候換成韓文
const KOREAN = `首爾=서울 釜山=부산 濟州=제주 仁川=인천 明洞=명동 弘大=홍대 江南=강남 東大門=동대문 南大門=남대문 梨泰院=이태원 聖水=성수 仁寺洞=인사동 北村=북촌
汝矣島=여의도 海雲台=해운대 廣安里=광안리 甘川洞=감천 西面=서면 南浦=남포 樂天=롯데 新羅=신라 世界=월드 韓屋村=한옥마을 文化村=문화마을 市場=시장 塔=타워 機場=공항 大學=대학교
蔘雞湯=삼계탕 炸雞=치킨 餃子=교자 烤肉=고기 本店=본점 大飯店=호텔 大酒店=호텔 飯店=호텔 酒店=호텔 車站=역 站=역`
  .split(/\s/)
  .map((pair) => pair.split('='));

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
const toJa = (s: string) => swap(WORDS.reduce((t, [zh, , ja]) => t.replace(zh, ja), s), toJaChar);
const toKo = (s: string) => KOREAN.reduce((t, [zh, ko]) => t.split(zh).join(ko), s);
const toEn = (s: string, words = WORDS) => tidy(words.reduce((t, [zh, en]) => t.replace(zh, ` ${en} `), s));
const BRANDS = WORDS.slice(0, WORDS.findIndex(([, en]) => en === 'Seoul')); // 後面的是地名

// 店家的種類和分店說法，地圖上常常沒有寫，有沒有對上都不算錯
const GENERIC = /ホテル|호텔|hotel|大?饭店|大?酒店|ラーメン|ramen|拉面|大阪烧|お好み焼き|okonomiyaki|天然温泉|名代|レストラン|餐厅|本店|本馆|总店|본점|車站|车站|駅|驿|站|station|店|^the |の|之|展望台/g;

/** 中日韓文字一字一個單位，英文和數字一個詞一個單位。 */
const units = (s: string) => s.match(/[a-z0-9']+|[\p{L}ー]/gu) ?? [];
const core = (s: string) => tidy(fold(s).replace(GENERIC, ' ').replace(/[^\p{L}\p{N}ー']+/gu, ' ')) || fold(s);

/** units 裡有多少比例出現在 text：單一個字容易碰巧相同，所以中日韓文字要連續兩個字才算。 */
function covered(of: string, text: string) {
  const words = new Set(text.match(/[a-z0-9']+/g));
  const flat = text.replace(/[^\p{L}\p{N}ー]/gu, '');
  let hit = 0;
  let all = 0;
  for (const run of of.match(/[a-z0-9']+|[^a-z0-9'\P{L}]+/gu) ?? []) {
    if (/^[a-z0-9']/.test(run)) {
      const w = Math.min(run.length, 4);
      all += w;
      if (words.has(run)) hit += w;
      continue;
    }
    const u = units(run);
    all += u.length;
    u.forEach((c, i) => {
      if (u.length === 1 ? flat.includes(c) : flat.includes(c + u[i + 1]) || flat.includes(u[i - 1] + c)) hit++;
    });
  }
  return all ? hit / all : 0;
}

interface Found extends Candidate {
  id: string;
  names: string[];
  type: string;
  fame: number;
}

const answered = new Map<string, unknown>(); // 同樣的問題不重複問
async function getJson(url: string) {
  if (answered.has(url)) return answered.get(url) as any;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`地點搜尋失敗（${res.status}）`);
  const data = await res.json();
  answered.set(url, data);
  return data;
}

// Nominatim 規定每秒最多一次
let nextSlot = 0;
async function nominatim(query: string, box: string): Promise<Found[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&namedetails=1&accept-language=zh-TW${box}&q=${encodeURIComponent(query)}`;
  if (!answered.has(url)) {
    const wait = nextSlot - Date.now();
    nextSlot = Math.max(nextSlot, Date.now()) + 1100;
    if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  }
  const rows: { osm_type: string; osm_id: number; display_name: string; lat: string; lon: string; type: string; importance: number; namedetails: Record<string, string> | null }[] =
    await getJson(url);
  return rows.map((r) => ({
    id: r.osm_type?.[0].toUpperCase() + r.osm_id,
    label: r.display_name,
    pos: [Number(r.lat), Number(r.lon)],
    names: Object.entries(r.namedetails ?? {}).flatMap(([k, v]) => (/name|brand/.test(k) ? v.split(';') : [])),
    type: r.type,
    fame: r.importance,
  }));
}

async function photon(query: string, near: LatLng, r: number): Promise<Found[]> {
  const box = [near[1] - r, near[0] - r, near[1] + r, near[0] + r].join();
  const { features }: { features: { properties: Record<string, string>; geometry: { coordinates: [number, number] } }[] } =
    await getJson(`https://photon.komoot.io/api/?limit=15&lat=${near[0]}&lon=${near[1]}&bbox=${box}&q=${encodeURIComponent(query)}`);
  return features.map(({ properties: p, geometry: { coordinates: [lng, lat] } }) => ({
    id: p.osm_type + p.osm_id,
    label: [...new Set([p.name, p.housenumber, p.street, p.locality, p.district, p.city, p.state, p.country])].filter(Boolean).join(', '),
    pos: [lat, lng],
    names: p.name ? [p.name] : [],
    type: p.osm_value,
    fame: 0,
  }));
}

const apart = (a: LatLng, b: LatLng) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111;

/** 名稱像不像要找的地方；null 代表不是，exact 代表要找的字都對上了。 */
function score(place: Found, wanted: string[], near: LatLng) {
  if (/bus_stop|traffic_signals|parking|motorway|bicycle|crossing|entrance/.test(place.type)) return null;
  const all = fold([...place.names, place.label].join(' | '));
  const names = place.names.map(fold);
  let best = 0;
  let exact = false;
  const mine = fold([...wanted, ...place.label.split(',').slice(1)].join(' '));
  for (const want of wanted) {
    const c = core(want);
    const full = covered(c, all);
    const own = Math.max(0, ...names.map((n) => covered(c, n)));
    const extra = Math.max(0, ...names.map((n) => covered(core(n), mine)));
    // 每個詞都要有著落，免得「某某店 京都車站」配對到車站；只對上大樓名稱的話列給使用者選
    const missing = c.split(/\s+/).some((t) => t && !covered(t, all));
    if (full < (missing ? 0.4 : 0.75) || own < 0.3 || extra < (missing ? 1 : 0.5)) continue;
    // 只有兩個字（例如「午餐」）時，名稱要幾乎一樣才算
    const tiny = c.length < 3 && !names.some((n) => covered(core(n), fold(want)) > 0.6);
    exact ||= full > 0.95 && extra > 0.6 && !missing && !tiny;
    best = Math.max(best, full + own * 0.5 + extra * 0.5 + covered(fold(want), all) * 0.3);
  }
  if (!best) return null;
  // 找「東京車站」時，車站裡的飯店和美術館不算找到
  if (wanted.some((w) => /(駅|站|역|station)$/i.test(w)) && !/station|halt/.test(place.type)) exact = false;
  const want = wanted.join(' ');
  const kind = /ホテル|hotel/i.test(want) ? /hotel|hostel|guest_house/ : /駅|station/i.test(want) ? /station/ : null;
  const points = best + (kind?.test(place.type) ? 0.3 : 0) + place.fame * 0.6 - Math.min(apart(place.pos, near) / 1000, 0.2);
  return { place, points, exact };
}

/** wanted：核對名稱用的各種寫法；tries：依序拿去搜尋的寫法，越後面越寬鬆。 */
export function rewrites(query: string, near: LatLng) {
  const text = tidy(query.normalize('NFKC').replace(/[〈〉《》「」【】()・,，、|]/g, ' ').replace(/天然[溫温]泉 *\S+[之の][湯汤]/, ''));
  const japan = near[1] > 129.5 && near[0] < 46; // 釜山以東
  // Google 的繁中名稱常是「中文名 原文名」
  const native = text.match(/(?:^|\s)((?:[^\s]*[\u3040-\u30fa\uac00-\ud7a3]).*)$/u)?.[1] ?? '';
  const main = native || text;
  const korea = !japan && near[1] > 124.5 && near[0] < 39;
  const local = japan ? toJa(main) : korea ? toKo(main) : main;
  const en = toEn(main);
  const wanted = [...new Set([main, local, en, toEn(main, BRANDS)])];
  // 只留品牌和城市，例如 Mitsui Garden Kyoto
  const brand = /[a-z]{3}/i.test(toEn(main, BRANDS)) ? tidy(en.replace(/\b(Hotel|Station|Ekimae)\b|[^\x20-\x7e]+/g, ' ')) : '';
  const short = (s: string) => tidy(s.replace(/総?本店|本館|別館|본점/g, ' ').replace(/([^飯酒\s])店(?=\s|$)/g, '$1').replace(/ラーメン|お好み焼き|展望台/g, ' '));
  const tries = [main, local.replace(/(\S)\s(?=\S)/g, '$1'), short(local).replace(/駅$/, ''), en, short(local).split(' ').slice(0, -1).join(' '), brand, local.split(' ').pop()!];
  return { wanted, tries: [...new Set(tries.map(tidy))].filter((t) => [...t].length > 1).slice(0, 6) };
}

/** 有給 near 時優先找那附近的；再給 within（度）就只找這個範圍內。公用服務，只在使用者操作時呼叫。 */
export async function searchPlace(query: string, near?: LatLng | null, within?: number): Promise<Candidate[]> {
  const out = (list: Found[]): Candidate[] =>
    list
      .filter((a, i) => list.findIndex((b) => b.label === a.label) === i)
      .slice(0, 5)
      .map(({ label, pos, unsure }) => ({ label, pos, ...(unsure && { unsure }) }));
  if (!near) return out(await nominatim(query, ''));
  const r = within ?? 1;
  const box = `&viewbox=${near[1] - r},${near[0] + r},${near[1] + r},${near[0] - r}`;
  if (r < 0.1) return out(await nominatim(query, box + '&bounded=1')); // 地圖連結：範圍很小，不會配錯

  const zip = query.normalize('NFKC').match(/\d{3}-\d{4}/)?.[0];
  const { wanted, tries: all } = rewrites(query, near);
  const tries = zip ? all.slice(0, 1) : all; // 整串地址換寫法也沒用，直接看郵遞區號
  const seen = new Map<string, NonNullable<ReturnType<typeof score>>>();
  let failed = 0;
  // 沒有限定範圍時，第一次不限附近，才找得到出發的機場或富士山
  const rounds = [...(within ? [] : [{ text: tries[0], limit: '' }]), ...tries.map((text) => ({ text, limit: '&bounded=1' }))];
  for (const { text, limit } of rounds) {
    const answers = await Promise.allSettled([nominatim(text, box + limit), photon(text, near, r)]);
    if (answers.every((a) => a.status === 'rejected')) failed++;
    for (const place of answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : []))) {
      const s = score(place, wanted, near);
      if (s && s.points > (seen.get(place.id)?.points ?? 0)) seen.set(place.id, s);
    }
    if ([...seen.values()].some((s) => s.exact)) break;
  }
  if (!seen.size && failed === rounds.length) throw new Error('地點搜尋失敗，請稍後再試');
  const ranked = [...seen.values()].sort((a, b) => Number(b.exact) - Number(a.exact) || b.points - a.points);
  const top = ranked[0];
  if (top) {
    // 差不多像、卻在別處的地點：分不出是哪一間
    const same = /restaurant|food|cafe|hotel|bar|deli/.test(top.place.type) ? 0.15 : 0.7; // 車站、市場這類大的地方會有好幾個點
    const rival = ranked.some((x) => x.exact === top.exact && top.points - x.points < 0.1 && apart(x.place.pos, top.place.pos) > same);
    return out(ranked.map(({ place }) => (rival || !top.exact ? { ...place, unsure: true } : place)));
  }
  // 有郵遞區號就先給大概位置（日本的郵遞區號只涵蓋一個町）
  return zip ? out((await nominatim(zip, box + '&bounded=1')).filter((p) => p.label.startsWith(zip)).map((p) => ({ ...p, unsure: true }))) : [];
}
