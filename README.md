# KJ 旅遊日記

線條小狗主題的旅遊紀錄網站：React 放在 GitHub Pages，資料與圖片存在 Supabase。

## 第一次設定

1. 在 [Supabase](https://supabase.com) 建立專案，到 SQL Editor 依序貼上 `supabase/schema.sql`、`supabase/map-links.sql`、`supabase/upgrade-2.sql`、`supabase/upgrade-3.sql`、`supabase/upgrade-4.sql`、`supabase/upgrade-5.sql`、`supabase/upgrade-6.sql`、`supabase/upgrade-7.sql` 和 `supabase/upgrade-8.sql` 全文，各執行一次。
2. 把專案的 Project URL 與 anon public key 填進 `src/config.ts`（不要放 service_role key）。
3. GitHub repo → Settings → Pages → Source 選 **Deploy from a branch**，分支選 `gh-pages`、資料夾選 `/ (root)`。之後每次推上 `main`，GitHub Actions 會自動建置並更新 `gh-pages`。

網站沒有密碼，知道網址的人都能看、改、刪資料。

## 本機開發

需要 Node 22。

```bash
npm install
npm run dev     # 開發
npm test        # 邏輯測試
npm run build   # 型別檢查與建置
```

## 資料來源

- 天氣：Open-Meteo（未來 16 天內）
- 匯率：fawazahmed0/currency-api，查不到當天就用最新匯率
- 地圖底圖：OpenFreeMap；地名搜尋：OpenStreetMap（Nominatim 與 Photon）。座標一律存 WGS-84，開高德時才換成 GCJ-02
- 交通時間：走路、腳踏車、搭車用 FOSSGIS 的 OSRM（routing.openstreetmap.de）；火車、公車用 [Transitous](https://transitous.org/)
- 航班：民航局班表與桃園機場今日看板。設定 TDX 金鑰後會優先用 TDX（見 `supabase/upgrade-2.sql`）

## 換貼圖

直接替換 `public/stickers/` 裡的同名檔案（`.png` 是靜態圖，`.webp` 是動圖）。標籤用的小圖示畫在 `src/components/Doodle.tsx`。

程式碼以 MIT 授權（見 `LICENSE`）。官方線條小狗（Maltese）貼圖的版權屬於 Moonlab Studio，不在授權範圍內，這裡未取得授權，權利人要求時需撤下。
