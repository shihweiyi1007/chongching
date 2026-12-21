import { createClient } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import type { FlightInfo } from './flights';
import type { TripPlace } from './logic';
import type { Provider } from './maps';
import type { Mode } from './routes';

export const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANON_KEY || 'missing');
const BUCKET = 'shopping-images';

export interface Trip {
  id: string;
  name: string;
  location: string; // 所有地點名稱合在一起，給畫面顯示用
  places: TripPlace[];
  lat: number | null;
  lng: number | null;
  currency: string;
  start_date: string;
  end_date: string;
  day_titles: Record<string, string>; // 日期 → 當天的小標題
}

export type ItemCategory = 'sight' | 'food' | 'lodging' | 'airport' | 'transport' | 'shopping' | 'other';

export interface Item {
  id: string;
  trip_id: string;
  day_date: string;
  start_time: string;
  category: ItemCategory;
  lodging_id: string | null; // 有值時，名稱和位置以登記的住宿為準
  nickname: string;
  place_name: string;
  map_provider: Provider;
  lat: number | null;
  lng: number | null;
  stay_minutes: number;
  description: string;
  tip: string;
  website: string;
  photo_url: string; // 選填
  photo_credit: string; // 作者／授權
  rating: number | null;
}

export type ExpenseCategory = 'food' | 'shopping' | 'transport' | 'lodging' | 'flight' | 'other';

export interface Expense {
  id: string;
  trip_id: string;
  spend_date: string;
  name: string;
  amount: number;
  currency: string;
  rate_to_twd: number;
  amount_twd: number;
  category: ExpenseCategory;
  lodging_id: string | null;
  flight_id: string | null;
  rate_on: string | null; // 哪一天查的匯率
}

export interface ShoppingCategory {
  id: string;
  trip_id: string;
  kind: string;
}

export interface ShoppingItem {
  id: string;
  trip_id: string;
  category_id: string;
  name: string;
  where_to_buy: string;
  image_path: string | null;
  done: boolean;
}

export interface Lodging {
  id: string;
  trip_id: string;
  nickname: string;
  name: string;
  address: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  map_provider: Provider;
}

/** 拿去地圖 App 搜尋的文字，不含自取的暱稱。 */
export const lodgingMapName = (l: Lodging) =>
  l.map_provider === 'google' ? `${l.name} ${l.address}`.trim() : l.address || l.name;

export interface Flight {
  id: string;
  trip_id: string;
  direction: 'outbound' | 'return';
  flight_no: string;
  flight_date: string | null;
  flight_time: string | null; // 起飛
  airport: string;
  arrive_time: string | null;
  arrive_airport: string;
  dep_code: string; // IATA 代碼，例如 TPE
  arr_code: string;
  dep_terminal: string;
  arr_terminal: string;
  airline: string;
  extras: string; // 一行一項
  map_provider: Provider;
}

export interface Transport {
  id: string;
  trip_id: string;
  from_item: string;
  to_item: string;
  mode: Mode;
  flight_id: string | null; // 飛機：照這個航班的起飛、降落時間
  minutes: number;
  auto: boolean; // false 表示分鐘數是自己填的
  tip: string;
  photos: string[]; // 時刻表、路線圖等照片的網址
}

export type WishKind = Extract<ItemCategory, 'sight' | 'food' | 'shopping'>;

/** 想去清單：每天各自一份，排進行程後 item_id 指向那筆行程。 */
export interface Wish {
  id: string;
  trip_id: string;
  day_date: string;
  kind: WishKind;
  name: string;
  map_provider: Provider;
  lat: number | null;
  lng: number | null;
  intro: string;
  item_id: string | null;
}

export interface Note {
  id: string;
  trip_id: string;
  content: string;
  done: boolean;
}

export interface Tables {
  trips: Trip;
  itinerary_items: Item;
  expenses: Expense;
  shopping_categories: ShoppingCategory;
  shopping_items: ShoppingItem;
  lodgings: Lodging;
  flights: Flight;
  notes: Note;
  transports: Transport;
  wishes: Wish;
}

export interface TripWithStats extends Trip {
  itinerary_items: Pick<Item, 'rating'>[];
  expenses: Pick<Expense, 'amount' | 'amount_twd' | 'currency'>[];
}

export function useTrips() {
  return useQuery({
    queryKey: ['db', 'trips'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trips')
        .select('*, itinerary_items(rating), expenses(amount, amount_twd, currency)');
      if (error) throw error;
      return data as unknown as TripWithStats[];
    },
  });
}

/** 某趟旅行在指定資料表裡的所有資料，依建立時間排序。 */
export function useRows<K extends Exclude<keyof Tables, 'trips'>>(table: K, tripId: string) {
  return useQuery({
    queryKey: ['db', table, tripId],
    queryFn: async () => {
      const { data, error } = await supabase.from(table).select('*').eq('trip_id', tripId).order('created_at');
      if (error) throw error;
      return data as unknown as Tables[K][];
    },
  });
}

function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['db'] });
}

/** 有 id 就更新，沒有就新增。重新抓完資料後才算完成。 */
export function useSave<K extends keyof Tables>(table: K) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (draft: Partial<Tables[K]>) => {
      const { id, ...values } = draft as any;
      const query = id ? supabase.from(table).update(values).eq('id', id) : supabase.from(table).insert(values);
      const { data, error } = await query.select().single();
      if (error) throw error;
      return data as unknown as Tables[K];
    },
    onSuccess: refresh,
  });
}

/** 一次改好幾個行程的開始時間（交通重排用），全部改完才重新讀取。 */
export function useShiftTimes() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (changes: Map<string, string>) => {
      const results = await Promise.all(
        [...changes].map(([id, start_time]) => supabase.from('itinerary_items').update({ start_time }).eq('id', id)),
      );
      const failed = results.find((r) => r.error);
      if (failed) throw failed.error;
    },
    onSuccess: refresh,
  });
}

/**
 * 新增兩個行程之間的交通。一個行程只能有一筆出發的交通；中間插入或移動行程後，
 * 舊的那筆不會顯示但還在，所以直接用新的取代。
 */
export function useAddTransport() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (draft: Omit<Transport, 'id'>) => {
      const { error } = await supabase.from('transports').upsert(draft, { onConflict: 'from_item' });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

/** 刪掉這筆資料時，會跟著消失的圖片檔（含連帶刪除的資料）。 */
async function filesOf(table: keyof Tables, id: string): Promise<string[]> {
  const read = async (from: keyof Tables, column: string, filter: string): Promise<any[]> => {
    const { data, error } = await supabase.from(from).select(column).or(filter);
    if (error) throw error;
    return (data as any[]).map((row) => row[column]);
  };
  const shopping = (filter: string) => read('shopping_items', 'image_path', filter);
  const stops = async (filter: string) => ownPaths(await read('itinerary_items', 'photo_url', filter));
  const legs = async (filter: string) => ownPaths((await read('transports', 'photos', filter)).flat());
  const jobs: Partial<Record<keyof Tables, () => Promise<string[]>[]>> = {
    trips: () => [shopping(`trip_id.eq.${id}`), stops(`trip_id.eq.${id}`), legs(`trip_id.eq.${id}`)],
    shopping_categories: () => [shopping(`category_id.eq.${id}`)],
    shopping_items: () => [shopping(`id.eq.${id}`)],
    itinerary_items: () => [stops(`id.eq.${id}`), legs(`from_item.eq.${id},to_item.eq.${id}`)],
    flights: () => [legs(`flight_id.eq.${id}`)],
    transports: () => [legs(`id.eq.${id}`)],
  };
  return (await Promise.all(jobs[table]?.() ?? [])).flat().filter(Boolean);
}

export function useRemove(table: keyof Tables) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: string) => {
      const files = await filesOf(table, id);
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      if (files.length) await supabase.storage.from(BUCKET).remove(files);
    },
    onSuccess: refresh,
  });
}

/** 只挑出自己上傳的照片，換成儲存空間裡的路徑；維基百科的照片不歸我們管。 */
function ownPaths(urls: string[]): string[] {
  const prefix = imageUrl('');
  return urls.filter((url) => url?.startsWith(prefix)).map((url) => url.slice(prefix.length));
}

/** 刪掉不再使用的上傳照片。刪不掉只是多佔一點空間，不用打擾使用者。 */
export function dropPhotos(urls: string[]) {
  const paths = ownPaths(urls);
  if (paths.length) supabase.storage.from(BUCKET).remove(paths).catch(() => {});
}

export async function uploadImage(tripId: string, file: File): Promise<string> {
  const path = `${tripId}/${crypto.randomUUID()}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

export const removeImage = (path: string) => supabase.storage.from(BUCKET).remove([path]);

export const imageUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

/** 展開地圖短網址（瀏覽器不能自己追轉址，由資料庫函式代勞，見 supabase/map-links.sql）。 */
export async function expandMapLink(link: string): Promise<string[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase.rpc('resolve_map_link', { link });
    if (!error) return data as string[]; // 高德偶爾會連線逾時，重試通常就好
  }
  throw new Error('讀不到這個短網址，晚點再試，或直接輸入地名。');
}

/** 用航班編號和起飛日期查機場與時間（見 supabase/upgrade-2.sql）。 */
export async function lookupFlight(flight: string, date: string): Promise<FlightInfo[]> {
  const { data, error } = await supabase.rpc('lookup_flight', { flight, on_date: date });
  if (error) throw error;
  return data as FlightInfo[];
}

export function useSetting(key: string) {
  return useQuery({
    queryKey: ['db', 'settings', key],
    queryFn: async () => {
      const { data, error } = await supabase.from('settings').select('value').eq('key', key).maybeSingle();
      if (error) throw error;
      return (data?.value as string | undefined) ?? '';
    },
  });
}

export function useSaveSetting(key: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (value: string) => {
      const { error } = await supabase.from('settings').upsert({ key, value });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}
