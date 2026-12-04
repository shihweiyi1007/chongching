export interface FlightInfo {
  estimated: boolean; // 只查得到桃園機場今天的班表，日期和另一端的時間要自己確認
  dep: string;
  arr: string;
  dep_time: string | null;
  arr_time: string | null;
}

const AIRPORTS: Record<string, string> = {
  TPE: '桃園國際機場', TSA: '台北松山機場', KHH: '高雄國際機場', RMQ: '台中國際機場', TNN: '台南機場',
  KIX: '關西國際機場', UKB: '神戶機場', NRT: '成田國際機場', HND: '羽田機場', NGO: '中部國際機場', FUK: '福岡機場',
  CTS: '新千歲機場', OKA: '那霸機場', SDJ: '仙台機場', HIJ: '廣島機場', TAK: '高松機場', KMJ: '熊本機場',
  ICN: '仁川國際機場', GMP: '金浦國際機場', PUS: '金海國際機場', CJU: '濟州國際機場', TAE: '大邱國際機場',
  HKG: '香港國際機場', MFM: '澳門國際機場', BKK: '蘇凡納布機場', DMK: '廊曼國際機場', SIN: '樟宜機場', KUL: '吉隆坡國際機場',
  PVG: '上海浦東國際機場', CKG: '重慶江北國際機場', SGN: '新山一國際機場', HAN: '內排國際機場', DAD: '峴港國際機場',
};

export const airportName = (code: string) => AIRPORTS[code] ?? `${code} 機場`;

export const flightSearchUrl = (no: string, date: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`${no} ${date} 航班`)}`;
