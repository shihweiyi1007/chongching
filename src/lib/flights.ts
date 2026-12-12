export interface FlightInfo {
  estimated: boolean; // 只查得到桃園機場今天的班表，日期和另一端的時間要自己確認
  dep: string;
  arr: string;
  dep_time: string | null;
  arr_time: string | null;
}

interface Airport {
  name: string; // 全名
  short: string; // 卡片上代碼下面的小字，例如「大阪 關西」
  tz: number; // UTC 時差（小時）
}

const A = (name: string, short: string, tz: number): Airport => ({ name, short, tz });
const AIRPORTS: Record<string, Airport> = {
  TPE: A('桃園國際機場', '桃園', 8), TSA: A('台北松山機場', '台北 松山', 8), KHH: A('高雄國際機場', '高雄 小港', 8), RMQ: A('台中國際機場', '台中', 8), TNN: A('台南機場', '台南', 8),
  KIX: A('關西國際機場', '大阪 關西', 9), ITM: A('大阪伊丹機場', '大阪 伊丹', 9), UKB: A('神戶機場', '神戶', 9), NRT: A('成田國際機場', '東京 成田', 9), HND: A('羽田機場', '東京 羽田', 9),
  NGO: A('中部國際機場', '名古屋 中部', 9), FUK: A('福岡機場', '福岡', 9), CTS: A('新千歲機場', '札幌 新千歲', 9), OKA: A('那霸機場', '沖繩 那霸', 9), SDJ: A('仙台機場', '仙台', 9),
  HIJ: A('廣島機場', '廣島', 9), TAK: A('高松機場', '高松', 9), KMJ: A('熊本機場', '熊本', 9), KOJ: A('鹿兒島機場', '鹿兒島', 9), OKJ: A('岡山機場', '岡山', 9),
  ICN: A('仁川國際機場', '首爾 仁川', 9), GMP: A('金浦國際機場', '首爾 金浦', 9), PUS: A('金海國際機場', '釜山 金海', 9), CJU: A('濟州國際機場', '濟州', 9), TAE: A('大邱國際機場', '大邱', 9),
  HKG: A('香港國際機場', '香港', 8), MFM: A('澳門國際機場', '澳門', 8), BKK: A('蘇凡納布機場', '曼谷 蘇凡納布', 7), DMK: A('廊曼國際機場', '曼谷 廊曼', 7),
  SIN: A('樟宜機場', '新加坡 樟宜', 8), KUL: A('吉隆坡國際機場', '吉隆坡', 8), PVG: A('上海浦東國際機場', '上海 浦東', 8), SHA: A('上海虹橋國際機場', '上海 虹橋', 8),
  PEK: A('北京首都國際機場', '北京 首都', 8), CKG: A('重慶江北國際機場', '重慶 江北', 8), CTU: A('成都天府國際機場', '成都 天府', 8), TFU: A('成都天府國際機場', '成都 天府', 8),
  SGN: A('新山一國際機場', '胡志明市', 7), HAN: A('內排國際機場', '河內', 7), DAD: A('峴港國際機場', '峴港', 7), MNL: A('馬尼拉國際機場', '馬尼拉', 8), CEB: A('宿霧國際機場', '宿霧', 8),
};

export const airportName = (code: string) => AIRPORTS[code]?.name ?? `${code} 機場`;

/** 找機場代碼：已經是代碼就直接用，否則用中文名稱對照（舊資料只存名稱）。 */
export function airportCode(code: string, name: string): string {
  const c = code.trim().toUpperCase();
  if (c) return c;
  if (/^[A-Z]{3}$/i.test(name.trim())) return name.trim().toUpperCase();
  return Object.keys(AIRPORTS).find((k) => AIRPORTS[k].name === name.trim() || name.includes(AIRPORTS[k].short.split(' ').pop()!)) ?? '';
}

export const airportShort = (code: string) => AIRPORTS[code]?.short;

const AIRLINES: Record<string, string> = {
  BR: '長榮航空', CI: '中華航空', JX: '星宇航空', IT: '台灣虎航', AE: '華信航空', B7: '立榮航空',
  JL: '日本航空', NH: '全日空', MM: '樂桃航空', GK: '捷星日本', '7G': '星悅航空', BC: '天馬航空',
  KE: '大韓航空', OZ: '韓亞航空', '7C': '濟州航空', LJ: '真航空', TW: '德威航空', ZE: '易斯達航空', BX: '釜山航空', RS: '首爾航空',
  CX: '國泰航空', UO: '香港快運', HX: '香港航空', NX: '澳門航空', TR: '酷航', SQ: '新加坡航空',
  TG: '泰國航空', FD: '泰亞航', SL: '泰獅航', VZ: '越捷泰國', VJ: '越捷航空', VN: '越南航空', AK: '亞洲航空', D7: '全亞洲航空',
  MU: '東方航空', CA: '中國國際航空', CZ: '南方航空', '3U': '四川航空', PR: '菲律賓航空', '5J': '宿霧太平洋',
};

/** 從班機號碼猜航空公司，例如 BR132 → 長榮航空。 */
export const airlineOf = (no: string) => AIRLINES[no.trim().toUpperCase().slice(0, 2)] ?? '';

/** 飛行時間（分鐘），用兩端機場的時差換算；不認得機場或時間沒填回傳 null。 */
export function flightMinutes(dep: string, arr: string, depTime: string | null, arrTime: string | null): number | null {
  const a = AIRPORTS[dep];
  const b = AIRPORTS[arr];
  if (!a || !b || !depTime || !arrTime) return null;
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  let m = toMin(arrTime) - b.tz * 60 - (toMin(depTime) - a.tz * 60);
  while (m <= 0) m += 1440; // 跨日
  return m < 24 * 60 ? m : null;
}

export const flightSearchUrl = (no: string, date: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`${no} ${date} 航班`)}`;
