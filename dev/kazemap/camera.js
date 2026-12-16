// Kaze M2 — kadr kamery 3D na ośrodek na pionowym ekranie telefonu.
// Kąt bazowy: patrzenie pod górę (view_bearing z v19). W ±45° od niego szukamy kąta, przy którym ośrodek
// najlepiej wypełnia ekran (wydłużony ośrodek kładzie się wzdłuż ekranu, a stoki nadal są zwrócone do patrzącego).
// Zoom liczony jak cameraForBounds w Mapbox (kafle 512 px), plus lekkie zbliżenie, bo pochylona kamera oddala środek kadru.
// Czysty JS — testowany w tests/camera.test.mjs (porównany z Mapbox GL JS: Kotelnica 420×760 pt, 24 pt marginesu).
// współrzędne świata Mercatora przy zoomie 0 (kafel 512 pt), jak w Mapbox
const wx = (lng) => ((lng + 180) / 360) * 512;
const wy = (lat) => ((180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) * 512) / 360;

function fitZoom(b, bearing, { width, height, padding = {} }) {
  const t = (bearing * Math.PI) / 180, cos = Math.cos(t), sin = Math.sin(t);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [la, lo] of [[b.minLat, b.minLng], [b.minLat, b.maxLng], [b.maxLat, b.minLng], [b.maxLat, b.maxLng]]) {
    const x = wx(lo), y = wy(la);
    // obrót do osi ekranu przy kamerze obróconej o bearing (zgodnie z ruchem wskazówek zegara od północy)
    const sx = x * cos - y * sin, sy = x * sin + y * cos;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const w = Math.max(40, width - (padding.left || 0) - (padding.right || 0));
  const h = Math.max(40, height - (padding.top || 0) - (padding.bottom || 0));
  const zoom = Math.log2(Math.min(w / Math.max(1e-9, x1 - x0), h / Math.max(1e-9, y1 - y0)));
  return { zoom, center: [(b.minLng + b.maxLng) / 2, (b.minLat + b.maxLat) / 2] };
}

// Teren w 3D: góra o wysokości h (z przewyższeniem) jest bliżej kamery, więc wygląda na większą.
// Kamera Mapbox stoi 1,5 × wysokość widoku (w pikselach) nad środkiem (pole widzenia 36,87°).
const EARTH = 40075016.686;
export function terrainZoomFix(zoom, lat, height, eleM) {
  if (!(eleM > 0)) return 0;
  const mpp = (EARTH * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  const d = 1.5 * height * mpp;
  return d > eleM * 1.2 ? Math.log2(d / (d - eleM)) : 1;
}

/**
 * b: { minLat, maxLat, minLng, maxLng } (wiersz ośrodka albo bbox tras); view: { width, height, padding }.
 * ele: średnia wysokość ośrodka w metrach (już z przewyższeniem terenu), 0 = mapa płaska.
 * Zwraca { center: [lng, lat], zoom, bearing }.
 */
export function resortCamera(b, view, { bearing = 0, pitch = 58, spread = 45, step = 5, ele = 0 } = {}) {
  let best = null;
  for (let d = 0; d <= spread; d += step) {
    for (const s of d ? [d, -d] : [0]) {
      const br = (((bearing + s) % 360) + 360) % 360;
      const f = fitZoom(b, br, view);
      // remis rozstrzyga kąt bliższy „pod górę”: nowy kąt musi dawać wyraźnie większy ośrodek (+0,05 zoomu)
      if (!best || f.zoom > best.zoom + 0.05) best = { ...f, bearing: br };
    }
  }
  const fit = best.zoom - terrainZoomFix(best.zoom, best.center[1], view.height, ele);
  const zoom = Math.min(16.5, Math.max(9, fit + (pitch > 30 ? 0.3 : 0)));
  return { center: best.center, zoom, bearing: best.bearing, fit };
}
