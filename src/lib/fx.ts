export interface Rate {
  rate: number; // 1 單位外幣 = 多少台幣
  date: string; // 匯率實際日期
  exact: boolean; // false 表示查不到指定日期，改用最新匯率
}

async function load(version: string, currency: string): Promise<{ rate: number; date: string } | null> {
  const cur = currency.toLowerCase();
  const res = await fetch(
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${version}/v1/currencies/${cur}.json`,
  );
  if (!res.ok) return null;
  const json = await res.json();
  const rate = json[cur]?.twd;
  return typeof rate === 'number' ? { rate, date: json.date } : null;
}

export async function getRate(currency: string, date: string): Promise<Rate> {
  if (currency === 'TWD') return { rate: 1, date, exact: true };
  const dated = await load(date, currency).catch(() => null);
  if (dated) return { ...dated, exact: true };
  const latest = await load('latest', currency);
  if (!latest) throw new Error(`查不到 ${currency} 的匯率`);
  return { ...latest, exact: false };
}
