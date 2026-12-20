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

// 刪掉這些資料時，底下的 shopping 圖片檔也要一起刪
const IMAGE_OWNER: Partial<Record<keyof Tables, string>> = {
  trips: 'trip_id',
  shopping_categories: 'category_id',
  shopping_items: 'id',
};

export function useRemove(table: keyof Tables) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: string) => {
      const owner = IMAGE_OWNER[table];
      let images: string[] = [];
      if (owner) {
        const { data, error } = await supabase
          .from('shopping_items')
          .select('image_path')
          .eq(owner, id)
          .not('image_path', 'is', null);
        if (error) throw error;
        images = data.map((row: any) => row.image_path as string);
      }
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      if (images.length) await supabase.storage.from(BUCKET).remove(images);
    },
    onSuccess: refresh,
  });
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
