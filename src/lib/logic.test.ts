import { describe, expect, it } from 'vitest';
import { RAINBOW, areaName, averageRate, averageRating, ceil15, flightClock, flightEnds, groupOverlaps, reflow, nextStart, placesOn, rainbowColors, rainbowCount, splitPlaces, splitTrips, tripDays } from './logic';
import { gcjToWgs, parseLatLng, wgsToGcj } from './maps';

const trip = (id: string, start_date: string, end_date = start_date) => ({ id, start_date, end_date });

describe('彩虹', () => {
  it('依出發日配色，第八趟回到第一色', () => {
    const trips = Array.from({ length: 8 }, (_, i) => trip(`t${i}`, `2026-0${i + 1}-01`)).reverse();
    const colors = rainbowColors(trips);
    expect(colors.get('t0')).toBe(RAINBOW[0]);
    expect(colors.get('t7')).toBe(RAINBOW[0]);
    expect(colors.get('t6')).toBe(RAINBOW[6]);
  });
  it('滿七趟算一道彩虹', () => {
    expect([0, 6, 7, 14].map(rainbowCount)).toEqual([0, 0, 1, 2]);
  });
});

it('今天結束的旅行仍在規劃中，兩排各自排序', () => {
  const trips = [trip('old', '2026-01-01'), trip('far', '2026-12-20'), trip('recent', '2026-05-01'), trip('today', '2026-06-01')];
  const { planning, done } = splitTrips(trips, '2026-06-01');
  expect(planning.map((t) => t.id)).toEqual(['today', 'far']);
  expect(done.map((t) => t.id)).toEqual(['recent', 'old']);
});

it('換城市那天同時列出兩個地點', () => {
  const place = (name: string, from: string, to: string) => ({ name, from, to, lat: null, lng: null });
  const places = [place('東京', '2026-01-01', '2026-01-03'), place('大阪', '2026-01-03', '2026-01-05')];
  const names = (day: string) => placesOn(places, day).map((p) => p.name).join();
  expect(['2026-01-02', '2026-01-03', '2026-01-04'].map(names)).toEqual(['東京', '東京,大阪', '大阪']);
});

it('一次輸入多個地點會拆開，並補上國家', () => {
  expect(splitPlaces('日本大阪+京都')).toEqual(['日本 大阪', '日本 京都']);
  expect(splitPlaces('韓國首爾、釜山、日本 福岡')).toEqual(['韓國 首爾', '韓國 釜山', '日本 福岡']);
  expect(splitPlaces('台北 / 台中')).toEqual(['台北', '台中']);
  expect(splitPlaces('和歌山')).toEqual(['和歌山']);
});

it('多個地點時，行程歸到最近的城市', () => {
  const place = (name: string, lat: number, lng: number) => ({ name, lat, lng, from: '', to: '' });
  const places = [place('大阪', 34.69, 135.5), place('京都', 34.99, 135.76)];
  expect(areaName(places, [34.967, 135.773])).toBe('京都');
  expect(areaName(places, null)).toBe('');
  expect(areaName([places[0]], null)).toBe('大阪');
});

it('高德座標偏移只用在中國', () => {
  expect(wgsToGcj(35.71, 139.79)).toEqual([35.71, 139.79]);
  expect(wgsToGcj(37.56, 126.98)).toEqual([37.56, 126.98]);
  expect(wgsToGcj(29.557, 106.577)).not.toEqual([29.557, 106.577]);
});

it('新行程接在最後一個行程之後', () => {
  expect(nextStart([])).toBe('09:00');
  expect(nextStart([{ start_time: '11:00:00', stay_minutes: 90 }, { start_time: '09:00:00', stay_minutes: 30 }])).toBe('12:30');
  expect(nextStart([{ start_time: '23:00:00', stay_minutes: 120 }])).toBe('23:30');
});

it('紅眼航班的降落日是隔天', () => {
  const flight = { id: 'f', flight_no: 'BR1', flight_date: '2026-12-31', flight_time: '23:50', airport: '桃園', arrive_time: '03:20', arrive_airport: '關西' };
  expect(flightEnds(flight).map((e) => e.day)).toEqual(['2026-12-31', '2027-01-01']);
  expect(flightEnds({ ...flight, arrive_time: '23:55', airport: '' }).map((e) => e.day)).toEqual(['2026-12-31']);
});

it('旅行天數跨月', () => {
  expect(tripDays('2026-02-27', '2026-03-01')).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
});

it('重疊的行程同組，剛好接續的不算重疊', () => {
  const at = (start_time: string, stay_minutes: number) => ({ start_time, stay_minutes });
  const groups = groupOverlaps([at('11:00', 60), at('09:00', 60), at('09:30', 90), at('12:00', 0), at('12:00', 0)]);
  expect(groups.map((g) => g.map((i) => i.start_time))).toEqual([['09:00', '09:30'], ['11:00'], ['12:00', '12:00']]);
});

it('平均評價略過未評分，平均匯率只算當地幣別', () => {
  expect(averageRating([{ rating: 5 }, { rating: null }, { rating: 4 }])).toBe(4.5);
  expect(averageRating([{ rating: null }])).toBeNull();
  const expenses = [
    { amount: 100, amount_twd: 400, currency: 'CNY' },
    { amount: 300, amount_twd: 1400, currency: 'CNY' },
    { amount: 999, amount_twd: 999, currency: 'TWD' },
  ];
  expect(averageRate(expenses, 'CNY')).toBe(4.5);
});

it('座標換算可還原，經緯度順序自動判斷', () => {
  const [lat, lng] = gcjToWgs(...wgsToGcj(29.5572, 106.577));
  expect(lat).toBeCloseTo(29.5572, 5);
  expect(lng).toBeCloseTo(106.577, 5);
  expect(parseLatLng('106.577, 29.557')).toEqual([29.557, 106.577]);
  expect(parseLatLng('解放碑')).toBeNull();
});

it('交通抵達時間進位到 15 分', () => {
  expect([14 * 60 + 10, 14 * 60 + 16, 14 * 60 + 15].map(ceil15).map((m) => `${Math.floor(m / 60)}:${m % 60}`)).toEqual(['14:15', '14:30', '14:15']);
});

describe('依交通重排', () => {
  const at = (id: string, start_time: string, stay_minutes = 60) => ({ id, start_time, stay_minutes });
  const day = [at('a', '10:00'), at('b', '11:00'), at('c', '13:00'), at('d', '15:00')];
  it('目的地從抵達時間開始，後面全部一起延', () => {
    // a 11:00 出發，走 40 分鐘 11:40 到，b 改 11:45，後面延 45 分鐘
    expect(Object.fromEntries(reflow(day, [{ from_item: 'a', to_item: 'b', minutes: 40 }]))).toEqual({ b: '11:45', c: '13:45', d: '15:45' });
  });
  it('提早到就往前移', () => {
    expect(Object.fromEntries(reflow(day, [{ from_item: 'b', to_item: 'c', minutes: 10 }]))).toEqual({ c: '12:15', d: '14:15' });
  });
  it('已經排好就不改，中間插了別的行程的交通不算', () => {
    expect(reflow(day, [{ from_item: 'a', to_item: 'b', minutes: 0 }]).size).toBe(0);
    expect(reflow(day, [{ from_item: 'a', to_item: 'c', minutes: 300 }]).size).toBe(0);
  });
  it('連續兩段交通依序推', () => {
    const legs = [{ from_item: 'a', to_item: 'b', minutes: 40 }, { from_item: 'b', to_item: 'c', minutes: 20 }];
    // b 11:45 開始停 60 分 12:45 出發，20 分鐘 13:05 到，c 13:15，d 跟著 c 的移動
    expect(Object.fromEntries(reflow(day, legs))).toEqual({ b: '11:45', c: '13:15', d: '15:15' });
  });

  it('飛機照航班時間，不管前一個行程幾點結束', () => {
    const f = { id: 'f', flight_no: 'BR198', flight_date: '2027-01-08', flight_time: '08:50:00', airport: 'TPE', arrive_time: '13:05:00', arrive_airport: 'NRT' };
    const fixed = flightClock(f)!;
    expect(fixed).toEqual({ depart: 530, arrive: 785 });
    expect(Object.fromEntries(reflow(day, [{ from_item: 'a', to_item: 'b', minutes: 255, fixed }]))).toEqual({ b: '13:15', c: '15:15', d: '17:15' });
    expect(flightClock({ ...f, arrive_time: null })).toBeUndefined();
    expect(flightClock({ ...f, flight_time: '23:30', arrive_time: '03:40' })!.arrive).toBe(3 * 60 + 40 + 1440);
  });
});

describe('航班卡片', async () => {
  const { airportCode, flightMinutes, airlineOf } = await import('./flights');
  it('舊資料只有中文機場名稱也找得到代碼', () => {
    expect(airportCode('', '桃園國際機場')).toBe('TPE');
    expect(airportCode('', 'kix')).toBe('KIX');
    expect(airportCode('nrt', '隨便')).toBe('NRT');
    expect(airportCode('', '不知道的機場')).toBe('');
  });
  it('飛行時間換算時差', () => {
    expect(flightMinutes('TPE', 'KIX', '08:20', '11:55')).toBe(155); // 範例圖：約 2 小時 35 分
    expect(flightMinutes('KIX', 'TPE', '18:55', '21:20')).toBe(205); // 約 3 小時 25 分
    expect(flightMinutes('TPE', 'XXX', '08:20', '11:55')).toBeNull();
  });
  it('從班機號碼猜航空公司', () => {
    expect(airlineOf('br132')).toBe('長榮航空');
    expect(airlineOf('IT213')).toBe('台灣虎航');
  });
});

describe('照片名稱比對', async () => {
  const { sameName } = await import('./photos');
  it('繁簡日漢字和括號註解都算同一個', () => {
    expect(sameName('大阪城', '大阪城')).toBe(true);
    expect(sameName('黒門市場', '黑門市場')).toBe(true);
    expect(sameName('东大寺', '東大寺')).toBe(true);
    expect(sameName('羅漢寺 (重慶市)', '洪崖洞')).toBe(false);
    expect(sameName('大阪府', '大阪城')).toBe(false);
    expect(sameName('道頓堀', '一蘭拉麵 道頓堀店')).toBe(false);
    expect(sameName('大阪城公園車站', '大阪城')).toBe(false);
    expect(sameName('Tokyo Skytree', '東京晴空塔')).toBe(false);
    expect(sameName('東京晴空塔', '晴空塔')).toBe(true);
  });
});
