import { expect, it } from 'vitest';
import { parseMapUrl, placeName, readMapLink } from './maplink';
import { wgsToGcj } from './maps';

// 真實的 goo.gl/maps 短網址轉址結果：畫面中心和店家位置差了約 700 公尺
const GOOGLE =
  'https://www.google.co.jp/maps/place/%E3%81%93%E3%81%AA%E3%81%AA+%E9%98%AA%E6%80%A5%E4%B8%89%E7%95%AA%E8%A1%97%E5%BA%97/@34.7029713,135.4901585,15.75z/data=!4m6!3m5!1s0x6000e692107a6b63:0x42c7139fb85204fd!8m2!3d34.7043974!4d135.4983071!16s%2Fg%2F1tjz7v2l?entry=tts&shorturl=1';

it('Google 取店家位置而不是畫面中心', () => {
  expect(parseMapUrl(GOOGLE)).toEqual({ provider: 'google', name: 'こなな 阪急三番街店', pos: [34.7043974, 135.4983071] });
  expect(parseMapUrl('https://www.google.com/maps?q=25.0339,121.5645')?.pos).toEqual([25.0339, 121.5645]);
  expect(parseMapUrl('https://www.google.com/maps/@34.7,135.5,15z')?.pos).toEqual([34.7, 135.5]);
  expect(parseMapUrl('https://maps.google.com/?q=清水寺&ftid=0x1:0x2')).toMatchObject({ provider: 'google', name: '清水寺', pos: null });
});

it('高德座標換算回一般座標', () => {
  const [lat, lng] = wgsToGcj(29.5572, 106.577);
  for (const url of [
    `https://uri.amap.com/marker?position=${lng},${lat}&name=解放碑`,
    `https://wb.amap.com/?p=B0017,${lat},${lng},解放碑,民權路`,
    `https://wb.amap.com/?q=${lat},${lng},解放碑`,
  ]) {
    const link = parseMapUrl(url)!;
    expect(link.name).toBe('解放碑');
    expect(link.pos![0]).toBeCloseTo(29.5572, 5);
    expect(link.pos![1]).toBeCloseTo(106.577, 5);
  }
});

it('手機分享的連結沒有座標時，拆出店名並推算大概位置', () => {
  expect(placeName('〒540-8501 大阪府大阪市中央区大手前４丁目１−２０ NHK大阪ホール')).toBe('NHK大阪ホール');
  expect(placeName('銀座廣場飯店 2 Chome-11-6 Ginza, Chuo City, Tokyo 104-0061日本')).toBe('銀座廣場飯店');
  expect(placeName('Trattoria no zu Totó, Via dei Candelai, 110, 90134 Palermo PA')).toBe('Trattoria no zu Totó');
  expect(placeName('25 Whiting Square, Boston PE21 9JW, UK')).toBe('25 Whiting Square');
  const link = parseMapUrl('https://www.google.com/maps/place/NHK/data=!4m2!3m1!1s0x6000e7318cebf8ab:0x455bf6b0e3599d16')!;
  expect(link.near![0]).toBeCloseTo(34.68, 1);
  expect(link.near![1]).toBeCloseTo(135.52, 1);
});

it('Naver 與不認得的網址', () => {
  expect(parseMapUrl('https://map.naver.com/p/entry/place/1?lng=126.977&lat=37.5796')?.pos).toEqual([37.5796, 126.977]);
  expect(parseMapUrl('https://example.com/@1,2')).toBeNull();
});

it('分享文字裡的短網址會先展開', async () => {
  const seen: string[] = [];
  const link = await readMapLink('こなな https://maps.app.goo.gl/abc123 來看看', async (u) => {
    seen.push(u);
    return [GOOGLE, 'https://consent.google.com/ml'];
  });
  expect(seen).toEqual(['https://maps.app.goo.gl/abc123']);
  expect(link?.pos).toEqual([34.7043974, 135.4983071]);
  expect(await readMapLink('沒有網址', async () => [])).toBeNull();
});
