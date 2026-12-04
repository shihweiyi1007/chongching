import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LatLng } from './maps';

// 假的地圖服務：網址（解碼後）包含 key 就回傳那些地點，資料取自真實回應
type Place = { name: string; at: LatLng; type?: string; label?: string; fame?: number };
let nominatim: Record<string, Place[]>;
let photon: Record<string, Place[]>;
let asked: string[];
let searchPlace: typeof import('./placeSearch').searchPlace;
const OSAKA: LatLng = [34.6937, 135.5023];

beforeEach(async () => {
  nominatim = {};
  photon = {};
  asked = [];
  vi.resetModules(); // 清掉記住的答案
  vi.stubGlobal('setTimeout', (fn: () => void) => queueMicrotask(fn)); // 不必真的等一秒
  vi.stubGlobal('fetch', async (url: string) => {
    const q = new URL(url).searchParams.get('q')!;
    asked.push(q);
    if (url.includes('nominatim')) {
      return Response.json(
        (nominatim[q] ?? []).map((p, i) => ({
          osm_type: 'node', osm_id: q.length * 1000 + i, display_name: p.label ?? p.name, lat: `${p.at[0]}`, lon: `${p.at[1]}`,
          type: p.type ?? 'restaurant', importance: p.fame ?? 0, namedetails: { name: p.name },
        })),
      );
    }
    return Response.json({
      features: (photon[q] ?? []).map((p, i) => ({
        properties: { osm_type: 'N', osm_id: q.length * 2000 + i, name: p.name, osm_value: p.type ?? 'restaurant', street: p.label },
        geometry: { coordinates: [p.at[1], p.at[0]] },
      })),
    });
  });
  ({ searchPlace } = await import('./placeSearch'));
});
afterEach(() => vi.unstubAllGlobals());

it('中日文混寫的飯店名稱，用日文部分找', async () => {
  nominatim['ヴィアインプライム 京都駅八条口'] = [{ name: 'ヴィアインプライム京都駅八条口', at: [34.9833, 135.7587], type: 'hotel' }];
  const [found] = await searchPlace('VIA INN飯店 京都站八條口 ヴィアインプライム 京都駅八条口', OSAKA);
  expect(found).toEqual({ label: 'ヴィアインプライム京都駅八条口', pos: [34.9833, 135.7587] });
});

it('中文飯店名稱換成日文', async () => {
  photon['三井ガーデンホテル京都駅前'] = [{ name: '三井ガーデンホテル京都駅前', at: [34.9869, 135.7614], type: 'hotel' }];
  expect((await searchPlace('三井花園飯店 京都站前', OSAKA, 1))[0].pos).toEqual([34.9869, 135.7614]);
});

it('分不出是哪一家分店就標示不確定', async () => {
  photon['551蓬萊'] = photon['551蓬莱'] = [
    { name: '551蓬莱', at: [34.7028, 135.4973] },
    { name: '551蓬莱', at: [34.6665, 135.5013], label: '難波' },
  ];
  const found = await searchPlace('551蓬萊 本店', OSAKA, 1);
  expect(found.length).toBe(2);
  expect(found.every((c) => c.unsure)).toBe(true);
});

it('不相干的結果不採用', async () => {
  nominatim['京都河原町站'] = [{ name: '北京新大都', at: [39.9, 116.3] }];
  nominatim['自由活動'] = [{ name: '活動中心廣場', at: [25.07, 121.53] }];
  expect(await searchPlace('京都河原町站', OSAKA)).toEqual([]);
  expect(await searchPlace('自由活動', OSAKA)).toEqual([]);
  nominatim['午餐'] = [{ name: '奈良午餐小店', at: [34.68, 135.83], label: '奈良午餐小店, 奈良市' }];
  expect((await searchPlace('午餐', OSAKA, 1)).some((c) => !c.unsure)).toBe(false);
});

it('一個服務掛掉時用另一個，兩個都掛掉才報錯', async () => {
  const both = fetch;
  photon['海遊館'] = [{ name: '海遊館', at: [34.6545, 135.4289], type: 'aquarium' }];
  vi.stubGlobal('fetch', (url: string) => (url.includes('nominatim') ? Promise.resolve(new Response('', { status: 503 })) : both(url)));
  expect((await searchPlace('海遊館', OSAKA))[0].pos).toEqual([34.6545, 135.4289]);
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  await expect(searchPlace('通天閣', OSAKA)).rejects.toThrow('地點搜尋失敗');
});

it('只有地址時用郵遞區號給大概位置', async () => {
  nominatim['601-8002'] = [{ name: '601-8002', at: [34.9834, 135.7589], type: 'postcode' }];
  expect(await searchPlace('日本〒601-8002 Kyoto, Minami Ward, 44番地１', OSAKA)).toEqual([{ label: '601-8002', pos: [34.9834, 135.7589], unsure: true }]);
});
