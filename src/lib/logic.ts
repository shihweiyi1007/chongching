// 不依賴畫面與網路的純邏輯，測試在 logic.test.ts。

export const RAINBOW = ['#ff9a9a', '#ffc078', '#ffe066', '#a5e09a', '#8fd3f4', '#9db2ff', '#d3a6f5'];

interface Dated {
  id: string;
  start_date: string;
  end_date: string;
}

/** 依出發日排序，循環使用彩虹七色。 */
export function rainbowColors(trips: Dated[]): Map<string, string> {
  const sorted = [...trips].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id.localeCompare(b.id));
  return new Map(sorted.map((t, i) => [t.id, RAINBOW[i % RAINBOW.length]]));
}

/** 已經集滿幾道完整的彩虹。 */
export const rainbowCount = (tripCount: number) => Math.floor(tripCount / RAINBOW.length);

export function splitTrips<T extends Dated>(trips: T[], today: string) {
  return {
    planning: trips.filter((t) => t.end_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    done: trips.filter((t) => t.end_date < today).sort((a, b) => b.end_date.localeCompare(a.end_date)),
  };
}

export function tripDays(start: string, end: string): string[] {
  const days: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  for (; d <= last; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  return days;
}

export interface TripPlace {
  name: string;
  lat: number | null;
  lng: number | null;
  from: string;
  to: string;
}

interface Located extends Omit<Dated, 'id'> {
  location: string;
  lat: number | null;
  lng: number | null;
  places: TripPlace[];
}

/** 多地點功能之前建立的旅行沒有 places，用原本的單一地點代替。 */
export function tripPlaces(t: Located): TripPlace[] {
  if (t.places?.length) return t.places;
  return [{ name: t.location, lat: t.lat, lng: t.lng, from: t.start_date, to: t.end_date }];
}

const COUNTRIES = ['日本', '韓國', '南韓', '中國', '台灣', '臺灣', '香港', '澳門', '泰國', '越南', '新加坡', '馬來西亞', '印尼', '菲律賓', '美國', '加拿大', '英國', '法國', '德國', '義大利', '西班牙', '瑞士', '澳洲', '紐西蘭'];

/** 「日本大阪+京都」→ ['日本 大阪', '日本 京都']。開頭的國家會套用到後面沒寫國家的地點。 */
export function splitPlaces(text: string): string[] {
  const parts = text.split(/[+＋、，/／&＆]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return parts;
  let country = '';
  return parts.map((part) => {
    const own = COUNTRIES.find((c) => part.startsWith(c));
    if (own) country = own;
    return `${country} ${own ? part.slice(own.length).trim() : part}`.trim();
  });
}

/** 當天所在的地點；那天沒有安排地點時列出全部。 */
export function placesOn(places: TripPlace[], day: string): TripPlace[] {
  const here = places.filter((p) => p.from <= day && day <= p.to);
  return here.length ? here : places;
}

/** 行程所在的地點名稱：當天只有一個地點就是它，多個則取離座標最近的。 */
export function areaName(places: TripPlace[], pos: [number, number] | null): string {
  if (places.length === 1) return places[0].name;
  if (!pos) return '';
  const distance = (p: TripPlace) => (p.lat == null || p.lng == null ? Infinity : Math.hypot(p.lat - pos[0], p.lng - pos[1]));
  return [...places].sort((a, b) => distance(a) - distance(b))[0].name;
}

interface FlightTimes {
  id: string;
  flight_no: string;
  flight_date: string | null;
  flight_time: string | null;
  airport: string;
  arrive_time: string | null;
  arrive_airport: string;
}

/** 降落時間比起飛早，就是隔天才到。 */
export const landsNextDay = (f: FlightTimes) => Boolean(f.flight_time && f.arrive_time && f.arrive_time < f.flight_time);

/** 航班的起飛與降落機場，給新增行程時挑選。 */
export function flightEnds(f: FlightTimes) {
  const day = f.flight_date ?? '';
  const landing = day && landsNextDay(f) ? new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10) : day;
  return [
    { key: `${f.id}-up`, what: '起飛', airport: f.airport, day, time: f.flight_time?.slice(0, 5) },
    { key: `${f.id}-down`, what: '降落', airport: f.arrive_airport, day: landing, time: f.arrive_time?.slice(0, 5) },
  ]
    .filter((end) => end.airport)
    .map((end) => ({ ...end, label: `${f.flight_no} ${end.what}・${end.airport}` }));
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 新行程預設接在當天最後一個行程結束之後。 */
export function nextStart(items: Timed[]): string {
  if (!items.length) return '09:00';
  const end = Math.max(...items.map((i) => toMinutes(i.start_time) + i.stay_minutes));
  const at = Math.min(end, 23 * 60 + 30);
  return clock(at);
}

interface Timed {
  start_time: string;
  stay_minutes: number;
}

export const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** 進位到下一個 15 分：14:10 → 14:15，14:16 → 14:30，14:15 不變。 */
export const ceil15 = (minutes: number) => Math.ceil(minutes / 15) * 15;

export interface Leg {
  from_item: string;
  to_item: string;
  minutes: number;
  /** 飛機：起飛、降落時間照航班，不從前一個行程算（分鐘，隔天降落會超過 1440）。 */
  fixed?: { depart: number; arrive: number };
}

/** 航班的起飛、降落時間（當地時間）；沒填齊回傳 undefined。 */
export function flightClock(f: FlightTimes) {
  if (!f.flight_time || !f.arrive_time) return undefined;
  return { depart: toMinutes(f.flight_time), arrive: toMinutes(f.arrive_time) + (landsNextDay(f) ? 1440 : 0) };
}

interface Stop extends Timed {
  id: string;
}

/** 某個行程到下一個行程的交通；兩個行程之間又插了別的行程就不算。 */
export const legAfter = <L extends Leg>(sorted: Stop[], k: number, legs: L[]) =>
  legs.find((l) => l.from_item === sorted[k]?.id && l.to_item === sorted[k + 1]?.id);

/** 出發 = 前一個行程開始 + 停留；抵達 = 出發 + 路上時間（沒有進位）。 */
export function legTimes(from: Timed, leg: Leg) {
  if (leg.fixed) return leg.fixed;
  const depart = toMinutes(from.start_time) + from.stay_minutes;
  return { depart, arrive: depart + leg.minutes };
}

/**
 * 依交通重排一天的行程：目的地改成抵達時間進位到 15 分，後面的行程全部移動同樣的時間。
 * 回傳要改的行程 id → 新的開始時間（HH:MM）。
 */
export function reflow(items: Stop[], legs: Leg[]): Map<string, string> {
  const time = new Map(items.map((i) => [i.id, toMinutes(i.start_time)]));
  const sorted = [...items].sort((a, b) => time.get(a.id)! - time.get(b.id)!);
  for (let k = 0; k < sorted.length - 1; k++) {
    const leg = legAfter(sorted, k, legs);
    if (!leg) continue;
    const { arrive } = legTimes({ ...sorted[k], start_time: clock(time.get(sorted[k].id)!) }, leg);
    const delta = Math.min(ceil15(arrive), 23 * 60 + 45) - time.get(sorted[k + 1].id)!;
    for (let j = k + 1; j < sorted.length && delta; j++) time.set(sorted[j].id, Math.max(0, Math.min(time.get(sorted[j].id)! + delta, 23 * 60 + 59)));
  }
  return new Map(items.filter((i) => time.get(i.id) !== toMinutes(i.start_time)).map((i) => [i.id, clock(time.get(i.id)!)]));
}

/** 依時間排序，並把時間重疊的行程放進同一組（畫面上顯示成資料夾）。 */
export function groupOverlaps<T extends Timed>(items: T[]): T[][] {
  const sorted = [...items].sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));
  const groups: T[][] = [];
  let groupEnd = -1;
  for (const item of sorted) {
    const start = toMinutes(item.start_time);
    const end = start + Math.max(item.stay_minutes, 1); // 沒填停留時間時，同一分鐘開始仍算重疊
    if (groups.length && start < groupEnd) {
      groups[groups.length - 1].push(item);
      groupEnd = Math.max(groupEnd, end);
    } else {
      groups.push([item]);
      groupEnd = end;
    }
  }
  return groups;
}

export function averageRating(items: { rating: number | null }[]): number | null {
  const rated = items.flatMap((i) => (i.rating == null ? [] : [i.rating]));
  return rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
}

interface Spent {
  amount: number;
  amount_twd: number;
  currency: string;
}

export const totalTwd = (expenses: Spent[]) => expenses.reduce((sum, e) => sum + e.amount_twd, 0);

/** 以金額加權的平均匯率，只計算該旅行當地幣別的花費。 */
export function averageRate(expenses: Spent[], currency: string): number | null {
  const local = expenses.filter((e) => e.currency === currency);
  const amount = local.reduce((sum, e) => sum + e.amount, 0);
  return amount > 0 ? totalTwd(local) / amount : null;
}
