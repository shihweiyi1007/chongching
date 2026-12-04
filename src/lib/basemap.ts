import '@maplibre/maplibre-gl-leaflet';
import L from 'leaflet';
import { setWorkerUrl, type ExpressionSpecification, type LayerSpecification, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

setWorkerUrl(workerUrl);

// 仿 Google 地圖配色的簡潔底圖：只留地區名和車站名，不放店家和路名。

const classIn = (classes: string[]): ExpressionSpecification => ['in', ['get', 'class'], ['literal', classes]];
const width = (at10: number, at18: number): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], 10, at10, 18, at18];
const label: ExpressionSpecification = ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']];

const fill = (id: string, color: string, filter?: ExpressionSpecification): LayerSpecification => ({
  id, type: 'fill', source: 'osm', 'source-layer': id, paint: { 'fill-color': color }, ...(filter && { filter }),
});
const road = (id: string, color: string, classes: string[], line: ExpressionSpecification, minzoom: number): LayerSpecification => ({
  id, type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom, filter: classIn(classes),
  layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': line },
});
const text = (id: string, sourceLayer: string, color: string, size: number, minzoom: number, filter: ExpressionSpecification): LayerSpecification => ({
  id, type: 'symbol', source: 'osm', 'source-layer': sourceLayer, minzoom, filter,
  layout: { 'text-field': label, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-padding': 12 },
  paint: { 'text-color': color, 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
});

const MAIN = ['trunk', 'primary'];
const MID = ['secondary', 'tertiary'];

const style: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#f5f3ee' } },
    fill('landcover', '#d3edd0', classIn(['wood', 'grass'])),
    fill('park', '#c5e8c5'),
    fill('water', '#a5daf2'),
    { ...fill('building', '#ebe8e1'), minzoom: 15 } as LayerSpecification,
    road('minor', '#ffffff', ['minor', 'service'], width(0.3, 14), 13),
    road('rail', '#c9c9cf', ['rail', 'transit'], width(0.6, 3), 11),
    road('mid-edge', '#dcdfe5', MID, width(1.2, 22), 11),
    road('mid', '#ffffff', MID, width(0.6, 19), 11),
    road('main-edge', '#cfd6e2', MAIN, width(2, 28), 8),
    road('main', '#ffffff', MAIN, width(1.2, 24), 8),
    road('motorway-edge', '#e8b84a', ['motorway'], width(2.4, 28), 6),
    road('motorway', '#fde293', ['motorway'], width(1.4, 24), 6),
    text('station', 'poi', '#4a6fa5', 12, 14, ['all', ['==', ['get', 'class'], 'railway'], ['==', ['get', 'subclass'], 'station']]),
    text('area', 'place', '#75655c', 12, 12, classIn(['suburb', 'village'])),
    text('city', 'place', '#3b2f2a', 15, 4, classIn(['city', 'town'])),
  ],
};

export function addBaseMap(map: L.Map): L.Layer {
  try {
    const layer = L.maplibreGL({ style, localIdeographFontFamily: "Huninn, 'PingFang TC', 'Noto Sans TC', sans-serif" });
    // 套件原本會延到下一個畫面才調整尺寸，那時地圖可能已經關掉而出錯，所以改成立刻調整
    Object.assign(layer, {
      _resize(this: any) {
        this._resizeContainer();
        this._glMap.resize();
        this._update();
      },
    });
    return layer.addTo(map);
  } catch {
    // 裝置不支援 WebGL 時，退回一般的圖片底圖
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
  }
}
