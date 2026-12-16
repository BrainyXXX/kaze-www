// Kaze M2 — styl mapy „Winter Alpine 3D” i warstwy ośrodka. Zapis w specyfikacji stylu Mapbox (kebab-case), więc ten sam
// opis rysuje apka (@rnmapbox/maps, przez toRN) i podgląd w przeglądarce (mapbox-gl JS).
//  • 3D Zima (domyślny): śnieżna biel i chłodny błękit w słońcu, głębokie niebieskie cienie po stronie odwróconej od słońca
//    (kierunek światła = prawdziwe położenie słońca), warstwice co 50 i 100 m, przygaszony las, skały i lodowce
//  • Satelita 3D: zdjęcia + teren + te same trasy
//  • Nachylenie: zima + nakładka stromości (raster z DEM, M2/M7)
//  • 2D: zima bez terenu, kamera z góry
// Trasy: smukła obwódka + rdzeń (1,4 / 2,6 / 4,0 px wg zoomu), kolory z briefu, freeride przerywany bursztyn-czerń,
// strzałki kierunku przy zbliżeniu, pastylki z numerem. Wyciągi: cienka grafitowa linia, kropki słupów, strzałki w górę.

export const PISTE_COLORS = { novice: '#22C55E', easy: '#0EA5E9', intermediate: '#EF4444', advanced: '#18181B', expert: '#18181B', freeride: '#F59E0B', extreme: '#F59E0B' };
export const TERRAIN_EXAGGERATION = 1.3;
export const TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const PITCH_3D = 58;
export const LAYER_MODES = ['winter', 'satellite', 'slope', 'flat'];

const F_REG = ['DIN Pro Medium', 'Arial Unicode MS Regular'];
const F_BOLD = ['DIN Pro Bold', 'Arial Unicode MS Bold'];

// paleta wg pory dnia i motywu
function palette(light, dark, summer) {
  const night = dark || light === 'night';
  // 0.8: lato (świat Rower) — zielone lasy i łąki, ciepłe światło, bez śnieżnej bieli
  if (summer && night) return {
    bg: '#17231F', wood: '#1B3A2A', woodLine: '#132A1F', rock: '#3A4440', glacier: '#2C3D60', water: '#173352',
    shadow: '#060D0A', highlight: '#8FB3A0', accent: '#294236', contour: '#9CC2AE', road: '#53675C', label: '#E1EEE6', halo: '#17231F',
    peak: '#F0F7F2', grass: '#20382B', fog: { color: '#17231F', 'high-color': '#26453A', 'space-color': '#0B1612', 'horizon-blend': 0.08, 'star-intensity': 0.25 },
  };
  if (summer) return {
    bg: '#EEF1E4', wood: '#A9C79B', woodLine: '#8FB383', rock: '#CFCBC0', glacier: '#EAF3FF', water: '#A9CDEE',
    shadow: '#56624E', highlight: '#FFF8E8', accent: '#9FB08C', contour: '#7B8E6A', road: '#FFFFFF', label: '#23301F', halo: '#EEF1E4',
    peak: '#1F2A1B', grass: '#D3E3B9', fog: { color: '#EAF0E2', 'high-color': '#B6D3EE', 'space-color': '#DCEBF8', 'horizon-blend': 0.05, 'star-intensity': 0 },
  };
  // 0.8: noc „w świetle księżyca”, nie czarna dziura — granat z jasnym, bladoniebieskim śniegiem na stokach,
  // widocznym reliefem i czytelnymi napisami (wcześniej tło #0C1424 i cienie prawie czarne: mapa w nocy była za ciemna)
  if (night) return {
    bg: '#1C2A45', wood: '#183230', woodLine: '#12271F', rock: '#36435C', glacier: '#2C3D60', water: '#15305A',
    shadow: '#070D1C', highlight: '#9CB0D8', accent: '#2E4066', contour: '#A9BCE3', road: '#52618A', label: '#E2E9F8', halo: '#1C2A45',
    peak: '#F2F6FD', fog: { color: '#1C2A45', 'high-color': '#2D4068', 'space-color': '#0D1530', 'horizon-blend': 0.08, 'star-intensity': 0.28 },
  };
  const warm = light === 'dusk' || light === 'dawn';
  return {
    bg: warm ? '#F7F2F1' : '#F4F7FB', wood: warm ? '#C7CEC8' : '#C3D0CD', woodLine: '#AFBDB9', rock: '#C9CED6', glacier: '#EAF3FF', water: '#BBD6F4',
    shadow: warm ? '#5B5F8F' : '#5F78A3', highlight: warm ? '#FFF1E6' : '#FFFFFF', accent: '#8FA2C4', contour: '#6E85AD', road: '#B8C2D3', label: '#283148', halo: '#F4F7FB',
    peak: '#1A2236', fog: warm
      ? { color: '#F6E3DA', 'high-color': '#E9B9B3', 'space-color': '#D7C6E6', 'horizon-blend': 0.06, 'star-intensity': 0 }
      : { color: '#E3ECF7', 'high-color': '#A9C4EF', 'space-color': '#D9E7FB', 'horizon-blend': 0.05, 'star-intensity': 0 },
  };
}

/**
 * Styl bazowy. mode: winter | satellite | slope | flat. light: dawn | day | dusk | night. sunAz: azymut słońca (0–360).
 * slopeTiles: adres kafli nachylenia (mapbox://… albo https://…/{z}/{x}/{y}.png) — warstwa pojawia się, gdy jest.
 */
export function baseStyle({ mode = 'winter', light = 'day', dark = false, sunAz = 180, slopeTiles = null, rockTiles = null, summer = false } = {}) {
  const P = palette(light, dark, summer);
  const sat = mode === 'satellite';
  const flat = mode === 'flat';
  // Mapbox: kierunek oświetlenia = skąd pada światło; cienie lądują po przeciwnej stronie (zbocza północne zimą w cieniu)
  const illum = ((sunAz % 360) + 360) % 360;
  const sources = {
    // ten sam złożony zbiór co w stylu Outdoors v12: paczka offline Outdoors (kazemap/offline.js) zapełnia tę samą pamięć kafli
    composite: { type: 'vector', url: 'mapbox://mapbox.mapbox-streets-v8,mapbox.mapbox-terrain-v2,mapbox.mapbox-bathymetry-v2' },
    // teren 3D i cieniowanie z otwartych AWS Terrain Tiles (terrarium): bez karty w Mapbox (Raster Tiles API wymaga płatności),
    // to samo źródło co nasza warstwa nachylenia; atrybucja wg tilezen/joerd
    dem: { type: 'raster-dem', tiles: [TERRARIUM], encoding: 'terrarium', tileSize: 256, maxzoom: 15,
      attribution: 'Teren: AWS Terrain Tiles (SRTM, Copernicus, EU-DEM © EEA, GMTED, ETOPO1)' },
  };
  if (sat) sources.satellite = { type: 'raster', url: 'mapbox://mapbox.satellite', tileSize: 256 };
  // skaliste granie tam, gdzie nachylenie przekracza 42° (z modelu terenu, funkcja slope?k=rock)
  if (!sat && rockTiles) sources.rock = { type: 'raster', tiles: [rockTiles], tileSize: 256, minzoom: 11, maxzoom: 14 };
  // kafle nachylenia z funkcji Supabase (slope): z11–z14, dalej Mapbox powiększa sam (mniej zapytań, gładko)
  if (mode === 'slope' && slopeTiles) sources.slope = slopeTiles.startsWith('mapbox://') ? { type: 'raster', url: slopeTiles, tileSize: 256 } : { type: 'raster', tiles: [slopeTiles], tileSize: 256, minzoom: 11, maxzoom: 14, attribution: 'Nachylenie: AWS Terrain Tiles (SRTM, Copernicus, EU-DEM)' };
  const layers = [
    { id: 'kz-bg', type: 'background', paint: { 'background-color': P.bg } },
  ];
  if (sat) {
    layers.push({ id: 'kz-sat', type: 'raster', source: 'satellite', paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.08, 'raster-brightness-max': dark ? 0.8 : 1 } });
  } else {
    layers.push(
      { id: 'kz-glacier', type: 'fill', source: 'composite', 'source-layer': 'landuse', filter: ['==', ['get', 'class'], 'glacier'], paint: { 'fill-color': P.glacier } },
      { id: 'kz-wood', type: 'fill', source: 'composite', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'],
        paint: { 'fill-color': P.wood, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.55, 14, 0.85] } },
      { id: 'kz-scrub', type: 'fill', source: 'composite', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'scrub'], paint: { 'fill-color': P.wood, 'fill-opacity': 0.35 } },
      ...(summer ? [{ id: 'kz-grass', type: 'fill', source: 'composite', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'crop']]], paint: { 'fill-color': P.grass, 'fill-opacity': 0.55 } }] : []),
      { id: 'kz-rock', type: 'fill', source: 'composite', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['rock', 'sand']]], paint: { 'fill-color': P.rock, 'fill-opacity': 0.9 } },
      { id: 'kz-water', type: 'fill', source: 'composite', 'source-layer': 'water', paint: { 'fill-color': P.water } },
    );
  }
  // cieniowanie z prawdziwego słońca: niebieskie cienie, białe nasłonecznione stoki
  layers.push({ id: 'kz-hillshade', type: 'hillshade', source: 'dem', paint: {
    'hillshade-shadow-color': P.shadow, 'hillshade-highlight-color': P.highlight, 'hillshade-accent-color': P.accent,
    'hillshade-exaggeration': sat ? 0.25 : flat ? 0.55 : 0.62, 'hillshade-illumination-direction': illum, 'hillshade-illumination-anchor': 'map',
  } });
  if (!sat && rockTiles) layers.push({ id: 'kz-rock-steep', type: 'raster', source: 'rock', minzoom: 11.5, paint: { 'raster-opacity': dark || light === 'night' ? 0.35 : 0.6, 'raster-resampling': 'linear' } });
  if (mode === 'slope' && slopeTiles) layers.push({ id: 'kz-slope', type: 'raster', source: 'slope', paint: { 'raster-opacity': 0.72, 'raster-resampling': 'linear' } });
  if (!sat) {
    // warstwice: co 50 m cieniutkie, co 100 m wyraźniejsze, opis przy zbliżeniu
    layers.push(
      { id: 'kz-contour-50', type: 'line', source: 'composite', 'source-layer': 'contour', minzoom: 12.5, filter: ['==', ['get', 'index'], 5],
        paint: { 'line-color': P.contour, 'line-opacity': 0.16, 'line-width': 0.5 } },
      { id: 'kz-contour-100', type: 'line', source: 'composite', 'source-layer': 'contour', minzoom: 11, filter: ['==', ['get', 'index'], 10],
        paint: { 'line-color': P.contour, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.18, 15, 0.34], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 15, 0.9] } },
      { id: 'kz-contour-label', type: 'symbol', source: 'composite', 'source-layer': 'contour', minzoom: 14.5, filter: ['==', ['get', 'index'], 10],
        layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'], 'text-font': F_REG, 'text-size': 9, 'text-max-angle': 25 },
        paint: { 'text-color': P.contour, 'text-halo-color': P.halo, 'text-halo-width': 1.2, 'text-opacity': 0.7 } },
      { id: 'kz-road', type: 'line', source: 'composite', 'source-layer': 'road', minzoom: 10,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'street', 'street_limited']]],
        paint: { 'line-color': P.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.4, 15, 1.6], 'line-opacity': 0.8 } },
      { id: 'kz-building', type: 'fill', source: 'composite', 'source-layer': 'building', minzoom: 14.5, paint: { 'fill-color': P.road, 'fill-opacity': 0.55 } },
    );
    if (summer) {
      // ścieżki rowerowe i trasy MTB (Mapbox Streets: drogi typu cycleway, a od zbliżenia także ścieżki path/track) — zieleń świata Rower
      layers.push(
        { id: 'kz-cycle-casing', type: 'line', source: 'composite', 'source-layer': 'road', minzoom: 10.5, filter: ['==', ['get', 'type'], 'cycleway'],
          layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark ? '#0B1612' : '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 10.5, 1.6, 16, 5] } },
        { id: 'kz-cycle', type: 'line', source: 'composite', 'source-layer': 'road', minzoom: 10.5, filter: ['==', ['get', 'type'], 'cycleway'],
          layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1F7A4C', 'line-width': ['interpolate', ['linear'], ['zoom'], 10.5, 0.8, 16, 2.8] } },
        { id: 'kz-trail', type: 'line', source: 'composite', 'source-layer': 'road', minzoom: 13, filter: ['all', ['==', ['get', 'class'], 'path'], ['match', ['get', 'type'], ['path', 'bridleway', 'mountain_bike'], true, false]],
          layout: { 'line-cap': 'round' }, paint: { 'line-color': dark ? '#9CC2AE' : '#6B4F2A', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 17, 1.8], 'line-dasharray': ['literal', [2, 1.5]], 'line-opacity': 0.8 } },
      );
    }
  }
  // nazwy miejscowości, szczyty z wysokością (widok ogólny), POI przy zbliżeniu (schroniska, parkingi, wypożyczalnie, widoki, toalety, pierwsza pomoc)
  layers.push(
    // LOD (brief 2.2): bez chaosu — tylko ważniejsze miejscowości (filterrank ≤ 2), przygaszone, z dużym odstępem
    { id: 'kz-place', type: 'symbol', source: 'composite', 'source-layer': 'place_label',
      filter: ['all', ['==', ['get', 'class'], 'settlement'], ['<=', ['get', 'filterrank'], 2]],
      layout: { 'text-field': ['get', 'name'], 'text-font': F_REG, 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 13], 'text-max-width': 8, 'text-padding': 30 },
      paint: { 'text-color': sat ? '#FFFFFF' : P.label, 'text-halo-color': sat ? 'rgba(0,0,0,0.55)' : P.halo, 'text-halo-width': 1.4, 'text-opacity': 0.75 } },
    { id: 'kz-peak', type: 'symbol', source: 'composite', 'source-layer': 'natural_label', minzoom: 10,
      // szczyty z wysokością: najwyższe wygrywają, duży odstęp między napisami (filterrank nie mówi o ważności: Kasprowy ma 5)
      filter: ['all', ['==', ['get', 'maki'], 'mountain'], ['has', 'elevation_m']],
      layout: { 'text-field': ['format', ['get', 'name'], { 'font-scale': 1 }, '\n', {}, ['concat', ['to-string', ['get', 'elevation_m']], ' m'], { 'font-scale': 0.85, 'text-font': ['literal', F_REG] }],
        'text-font': F_BOLD, 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.6], 'icon-image': 'mountain', 'icon-size': 0.8, 'symbol-sort-key': ['-', 0, ['get', 'elevation_m']], 'text-padding': 40 },
      paint: { 'text-color': sat ? '#FFFFFF' : P.peak, 'text-halo-color': sat ? 'rgba(0,0,0,0.6)' : P.halo, 'text-halo-width': 1.6, 'icon-opacity': 0.85 } },
    { id: 'kz-poi', type: 'symbol', source: 'composite', 'source-layer': 'poi_label', minzoom: 14,
      filter: ['in', ['get', 'maki'], ['literal', ['restaurant', 'cafe', 'fast-food', 'bar', 'beer', 'lodging', 'shelter', 'parking', 'parking-garage', 'toilet', 'viewpoint', 'hospital', 'doctor', 'emergency-phone', 'skiing', 'shop', 'information', 'aerialway']]],
      layout: { 'icon-image': ['get', 'maki'], 'icon-size': 0.9, 'text-field': ['step', ['zoom'], '', 15.5, ['get', 'name']], 'text-font': F_REG, 'text-size': 10,
        'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-optional': true, 'text-max-width': 8 },
      paint: { 'text-color': sat ? '#FFFFFF' : P.label, 'text-halo-color': sat ? 'rgba(0,0,0,0.55)' : P.halo, 'text-halo-width': 1.2 } },
  );
  const style = {
    version: 8,
    name: `Kaze ${mode}`,
    glyphs: 'mapbox://fonts/mapbox/{fontstack}/{range}.pbf',
    sprite: 'mapbox://sprites/mapbox/outdoors-v12',
    sources, layers,
    fog: P.fog,
  };
  if (!flat) style.terrain = { source: 'dem', exaggeration: TERRAIN_EXAGGERATION };
  return style;
}

// ——— warstwy ośrodka (źródła GeoJSON: kz-runs, kz-lifts, kz-stations, kz-sel, kz-nav) ———
const W = (a, b, c) => ['interpolate', ['exponential', 1.5], ['zoom'], 11, a * 0.7, 13, a, 15, b, 17, c];
// szerokość w metrach terenu: px = m / (m na piksel), m/px = 78 271,5 · cos(φ) / 2^z (kafle 512); φ ≈ 47° (Alpy–Tatry)
const SURF = (m) => ['interpolate', ['exponential', 2], ['zoom'], 10, (m * 1024) / 53400, 20, (m * 1048576) / 53400];
const isFree = ['in', ['get', 'difficulty'], ['literal', ['freeride', 'extreme']]];
const colorExpr = ['match', ['get', 'difficulty'], 'novice', PISTE_COLORS.novice, 'easy', PISTE_COLORS.easy, 'intermediate', PISTE_COLORS.intermediate,
  'advanced', PISTE_COLORS.advanced, 'expert', PISTE_COLORS.expert, 'freeride', PISTE_COLORS.freeride, 'extreme', PISTE_COLORS.extreme, '#6F7BA6'];

/**
 * Warstwy ośrodka. sel: id zaznaczonej trasy (reszta przygasa do 0,3). closed/stopped: zbiory id zamkniętych tras i stojących wyciągów.
 * dark: ciemny motyw. Zwraca listę warstw w kolejności rysowania.
 */
export function resortLayers({ sel = null, dark = false, sat = false, closed = [], stopped = [], liftPhase = 0 } = {}) {
  const dim = sel ? ['case', ['==', ['get', 'id'], sel], 1, 0.3] : 1;
  const closedExpr = ['in', ['get', 'id'], ['literal', closed]];
  const halo = dark || sat ? 'rgba(10,14,24,0.85)' : '#FFFFFF';
  const liftInk = dark || sat ? '#D5DCEA' : '#3A4252';
  const L = [];
  // główne arterie w widoku ogólnym: tylko trasy ≥ 600 m poniżej zoomu 12,5
  const lod = ['any', ['>=', ['zoom'], 12.5], ['>=', ['get', 'len'], 600]];
  // 0.8: prawdziwy kształt stoków (obszary z OSM): biała płaszczyzna śniegu z miękkim cieniem brzegu — szerokie stoki
  // i miejsca, gdzie trasy schodzą się w jedną (dół Kotelnicy Ekspres), wyglądają jak w naturze, a nie jak osobne paski
  L.push(
    { id: 'kz-area-edge', type: 'line', source: 'kz-areas', minzoom: 11.5,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': dark ? '#050A14' : '#5F78A3', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 9], 'line-blur': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 9],
        'line-opacity': dark ? 0.32 : sat ? 0.2 : 0.42 } },
    { id: 'kz-area-fill', type: 'fill', source: 'kz-areas',
      paint: { 'fill-color': dark ? '#D3DEF4' : '#FFFFFF', 'fill-opacity': sel ? (dark ? 0.32 : 0.6) : dark ? 0.52 : sat ? 0.38 : 0.94, 'fill-antialias': true } },
    { id: 'kz-area-rim', type: 'line', source: 'kz-areas', minzoom: 12.5,
      paint: { 'line-color': dark ? 'rgba(220,230,250,0.55)' : 'rgba(80,104,150,0.5)', 'line-width': ['interpolate', ['linear'], ['zoom'], 12.5, 0.5, 16, 1.1] } },
  );
  // trasy biegowe (fiolet, przerywane), saneczkowe (brąz, kropki) i skiturowe (morska zieleń, kreska-kropka) — inny wzór
  // niż trasy zjazdowe, także w legendzie listy
  const XC = { nordic: '#7C3AED', sled: '#B45309', skitour: '#0F766E', hike: '#64748B' };
  const xcColor = ['match', ['get', 'use'], 'nordic', XC.nordic, 'sled', XC.sled, 'skitour', XC.skitour, XC.hike];
  L.push(
    { id: 'kz-xc-casing', type: 'line', source: 'kz-xc', minzoom: 11.5, layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': halo, 'line-width': W(2.6, 3.8, 5.4), 'line-opacity': sel ? 0.4 : 0.9 } },
    { id: 'kz-xc-core', type: 'line', source: 'kz-xc', minzoom: 11.5, layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: { 'line-color': xcColor, 'line-width': W(1.3, 2.2, 3.2), 'line-opacity': sel ? 0.4 : 1,
        'line-dasharray': ['match', ['get', 'use'], 'nordic', ['literal', [2.2, 1.4]], 'sled', ['literal', [0.6, 1.4]], ['literal', [3, 1.2, 0.6, 1.2]]] } },
    { id: 'kz-xc-name', type: 'symbol', source: 'kz-xc', minzoom: 15, filter: ['!=', ['get', 'name'], ''],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': F_REG, 'text-size': 10, 'symbol-spacing': 420, 'text-offset': [0, -0.9] },
      paint: { 'text-color': xcColor, 'text-halo-color': halo, 'text-halo-width': 1.4 } },
  );
  L.push(
    // powierzchnia stoku: biały pas śniegu o realnej szerokości (~38 m w terenie przy każdym zbliżeniu), pod liniami tras —
    // przecina las jak prawdziwa przecinka; Narty/zima: śnieg, noc: blady błękit, satelita: półprzezroczysty
    // brzeg przecinki: miękki cień pod śniegiem, żeby biały pas było widać także na jasnym, bezleśnym terenie
    { id: 'kz-run-edge', type: 'line', source: 'kz-runs', filter: ['!', isFree], minzoom: 11.5,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': dark ? '#050A14' : '#5F78A3', 'line-width': SURF(50), 'line-blur': ['interpolate', ['linear'], ['zoom'], 12, 2, 16, 14],
        'line-opacity': sel ? ['case', ['==', ['get', 'id'], sel], 0.36, 0.12] : dark ? 0.3 : sat ? 0.25 : 0.34 } },
    { id: 'kz-run-surface', type: 'line', source: 'kz-runs', filter: ['!', isFree],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': dark ? '#D3DEF4' : '#FFFFFF', 'line-width': SURF(38), 'line-blur': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 6],
        'line-opacity': sel ? ['case', ['==', ['get', 'id'], sel], dark ? 0.62 : 0.95, dark ? 0.3 : 0.55] : dark ? 0.52 : sat ? 0.4 : 0.92 } },
    { id: 'kz-run-glow', type: 'line', source: 'kz-runs', filter: ['==', ['get', 'id'], sel || '__'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colorExpr, 'line-width': W(6, 10, 16), 'line-blur': W(4, 7, 10), 'line-opacity': 0.55 } },
    { id: 'kz-run-casing', type: 'line', source: 'kz-runs', filter: ['all', lod, ['!', isFree]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['case', ['in', ['get', 'difficulty'], ['literal', ['advanced', 'expert']]], '#FFFFFF', halo], 'line-width': W(2.6, 4.2, 6.2), 'line-blur': 0.4, 'line-opacity': dim } },
    { id: 'kz-run-core', type: 'line', source: 'kz-runs', filter: ['all', lod, ['!', isFree], ['!', closedExpr]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': colorExpr, 'line-width': W(1.4, 2.6, 4.0), 'line-opacity': dim } },
    // trasa zamknięta (zgłoszenia): szara, przerywana
    { id: 'kz-run-closed', type: 'line', source: 'kz-runs', filter: ['all', lod, ['!', isFree], closedExpr],
      layout: { 'line-cap': 'butt' },
      paint: { 'line-color': '#9AA3B5', 'line-width': W(1.4, 2.6, 4.0), 'line-dasharray': ['literal', [1.5, 1.5]], 'line-opacity': dim } },
    // freeride / ski route: przerywany bursztyn na czarnym — osobny wzór, także w legendzie
    { id: 'kz-free-casing', type: 'line', source: 'kz-runs', filter: ['all', lod, isFree], layout: { 'line-cap': 'butt' },
      paint: { 'line-color': '#18181B', 'line-width': W(2.4, 3.8, 5.6), 'line-opacity': dim } },
    { id: 'kz-free-core', type: 'line', source: 'kz-runs', filter: ['all', lod, isFree], layout: { 'line-cap': 'butt' },
      paint: { 'line-color': PISTE_COLORS.freeride, 'line-width': W(1.2, 2.2, 3.4), 'line-dasharray': ['literal', [2, 1.6]], 'line-opacity': dim } },
    // strzałki kierunku jazdy przy zbliżeniu (trasy są skierowane z góry na dół)
    { id: 'kz-run-flow', type: 'symbol', source: 'kz-runs', minzoom: 14.5,
      layout: { 'symbol-placement': 'line', 'symbol-spacing': ['interpolate', ['linear'], ['zoom'], 14.5, 70, 17, 110], 'icon-image': 'kz-chevron',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 14.5, 0.22, 17, 0.36], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map' },
      paint: { 'icon-color': ['case', ['in', ['get', 'difficulty'], ['literal', ['advanced', 'expert']]], '#FFFFFF', 'rgba(255,255,255,0.92)'], 'icon-opacity': dim } },
    // wyciągi: cienka grafitowa linia, kropki słupów, strzałki w górę
    { id: 'kz-lift-line', type: 'line', source: 'kz-lifts', layout: { 'line-cap': 'round' },
      paint: { 'line-color': ['case', ['in', ['get', 'id'], ['literal', stopped]], '#C0281C', liftInk], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 16, 1.6], 'line-opacity': sel ? 0.5 : 0.95 } },
    { id: 'kz-lift-pylons', type: 'line', source: 'kz-lifts', minzoom: 14,
      filter: ['!', ['in', ['get', 'kind'], ['literal', ['drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet']]]],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': liftInk, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.4, 17, 4], 'line-dasharray': ['literal', [0, 14]], 'line-opacity': sel ? 0.5 : 0.9 } },
    { id: 'kz-lift-arrows', type: 'symbol', source: 'kz-lifts', minzoom: 14,
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 140, 'icon-image': 'kz-chevron', 'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.2, 17, 0.3],
        'icon-allow-overlap': true, 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map' },
      paint: { 'icon-color': liftInk, 'icon-opacity': sel ? 0.5 : 0.9 } },
  );
  // mikropunkty płynące w górę po otwartych wyciągach (bliskie zbliżenie): gradient po długości linii przesuwany co klatkę
  if (liftPhase != null) {
    const stops = ['interpolate', ['linear'], ['line-progress']];
    const n = 8;
    for (let i = 0; i <= n * 4; i++) {
      const x = i / (n * 4);
      const local = ((x * n - liftPhase) % 1 + 1) % 1;
      stops.push(x, local < 0.12 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0)');
    }
    L.push({ id: 'kz-lift-flow', type: 'line', source: 'kz-lifts', minzoom: 15,
      filter: ['all', ['!', ['in', ['get', 'id'], ['literal', stopped]]], ['!=', ['get', 'status'], 'closed']],
      layout: { 'line-cap': 'round' }, paint: { 'line-gradient': stops, 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2.2, 17, 3.4], 'line-opacity': sel ? 0.4 : 0.85 } });
  }
  // pastylki z numerem trasy (zbliżenie), nazwy przy dużym zbliżeniu
  L.push(
    { id: 'kz-run-pill', type: 'symbol', source: 'kz-runs', minzoom: 13.8, filter: ['has', 'label'],
      layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': F_BOLD, 'text-size': 11, 'text-padding': 2,
        'icon-image': 'kz-pill', 'icon-text-fit': 'both', 'icon-text-fit-padding': [2, 6, 2, 6], 'text-rotation-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', 'symbol-sort-key': ['-', 0, ['get', 'len']] },
      paint: { 'icon-color': colorExpr, 'text-color': ['case', ['in', ['get', 'difficulty'], ['literal', ['freeride', 'extreme']]], '#18181B', '#FFFFFF'], 'icon-opacity': dim, 'text-opacity': dim } },
    { id: 'kz-run-name', type: 'symbol', source: 'kz-runs', minzoom: 15.6, filter: ['has', 'name'],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': F_REG, 'text-size': 10.5, 'symbol-spacing': 400, 'text-max-angle': 30, 'text-offset': [0, -0.9] },
      paint: { 'text-color': dark || sat ? '#FFFFFF' : '#1A2236', 'text-halo-color': halo, 'text-halo-width': 1.4, 'text-opacity': dim } },
    // 0.8: podpis z boku trasy (długość · spadek · nachylenie, oświetlona / naśnieżana). Mapbox sam chowa podpis, który
    // zasłaniałby inny napis albo pastylkę, więc widać go tylko tam, gdzie jest miejsce; zaznaczona trasa — zawsze
    { id: 'kz-run-info', type: 'symbol', source: 'kz-runs', minzoom: 15, filter: ['all', ['has', 'info'], ['>=', ['get', 'len'], 250], ['!=', ['get', 'id'], sel || '__']],
      layout: { 'symbol-placement': 'line-center', 'text-field': ['case', ['has', 'info2'], ['format', ['get', 'info'], {}, '\n', {}, ['get', 'info2'], { 'font-scale': 0.92 }], ['get', 'info']],
        'text-font': F_REG, 'text-size': 10.5, 'text-line-height': 1.25, 'text-anchor': 'left', 'text-offset': [1.6, 0], 'text-justify': 'left', 'text-max-width': 14,
        'icon-image': dark || sat ? 'kz-card-dark' : 'kz-card-light', 'icon-text-fit': 'both', 'icon-text-fit-padding': [4, 7, 4, 7],
        'text-rotation-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', 'symbol-sort-key': ['-', 0, ['get', 'len']], 'text-padding': 6 },
      paint: { 'text-color': dark || sat ? '#EEF2FB' : '#1A2236', 'text-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.4, 1], 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 15, 0, 15.4, 1] } },
    { id: 'kz-run-info-sel', type: 'symbol', source: 'kz-runs', minzoom: 12.5, filter: ['all', ['has', 'info'], ['==', ['get', 'id'], sel || '__']],
      layout: { 'symbol-placement': 'line-center', 'text-field': ['case', ['has', 'info2'], ['format', ['get', 'info'], {}, '\n', {}, ['get', 'info2'], { 'font-scale': 0.92 }], ['get', 'info']],
        'text-font': F_BOLD, 'text-size': 11.5, 'text-line-height': 1.25, 'text-anchor': 'left', 'text-offset': [1.6, 0], 'text-justify': 'left', 'text-max-width': 14,
        'icon-image': dark || sat ? 'kz-card-dark' : 'kz-card-light', 'icon-text-fit': 'both', 'icon-text-fit-padding': [5, 8, 5, 8],
        'text-rotation-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', 'text-allow-overlap': true, 'icon-allow-overlap': true },
      paint: { 'text-color': dark || sat ? '#FFFFFF' : '#1A2236' } },
    // stacje wyciągów: znaczek rodzaju (krzesło z liczbą miejsc, szybkie »», gondola, orczyk, talerzyk, taśma…) przy stacji dolnej,
    // nazwa i czas kolejki przy zbliżeniu; dłuższe wyciągi wygrywają, gdy znaczki by się nakładały
    { id: 'kz-station', type: 'symbol', source: 'kz-stations', minzoom: 13.2, filter: ['==', ['get', 'pos'], 'bottom'],
      layout: { 'icon-image': ['get', 'icon'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 13.2, 0.8, 15, 1], 'icon-allow-overlap': false, 'icon-padding': 1,
        'symbol-sort-key': ['-', 0, ['get', 'len']],
        'text-field': ['step', ['zoom'], '', 14.8, ['format', ['get', 'name'], {}, ['case', ['has', 'queue'], ['concat', '  ~', ['to-string', ['get', 'queue']], ' min'], ''], { 'font-scale': 0.9 }]],
        'text-font': F_BOLD, 'text-size': 10.5, 'text-anchor': 'left', 'text-offset': [1.3, 0], 'text-optional': true, 'text-max-width': 10 },
      paint: { 'text-color': dark || sat ? '#FFFFFF' : '#1A2236', 'text-halo-color': halo, 'text-halo-width': 1.4 } },
    { id: 'kz-station-top', type: 'circle', source: 'kz-stations', minzoom: 14, filter: ['==', ['get', 'pos'], 'top'],
      paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 2.5, 17, 4], 'circle-color': '#FFFFFF', 'circle-stroke-color': liftInk, 'circle-stroke-width': 1.6,
        'circle-pitch-alignment': 'map' } },
  );
  return L;
}

/** Świecąca ścieżka nawigacji (kz-nav): poświata + jasny rdzeń + przerywany odcinek pieszy. */
export function navLayers({ dark = false } = {}) {
  return [
    { id: 'kz-nav-glow', type: 'line', source: 'kz-nav', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#F596AA', 'line-width': W(8, 14, 20), 'line-blur': W(6, 9, 12), 'line-opacity': 0.6 } },
    { id: 'kz-nav-core', type: 'line', source: 'kz-nav', filter: ['!=', ['get', 'type'], 'walk'], layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': dark ? '#FFE3EA' : '#FFFFFF', 'line-width': W(2.4, 3.6, 5.2) } },
    { id: 'kz-nav-walk', type: 'line', source: 'kz-nav', filter: ['==', ['get', 'type'], 'walk'], layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#F596AA', 'line-width': W(1.6, 2.4, 3.2), 'line-dasharray': ['literal', [1, 1.5]] } },
  ];
}

/** Zaznaczona trasa w kolorze stromości (kz-sel z lineMetrics). stops: gradient z slopeGradient(). */
export function slopeSelLayer(gradient) {
  return { id: 'kz-sel-slope', type: 'line', source: 'kz-sel', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-gradient': gradient, 'line-width': W(3, 5, 7) } };
}

// skala stromości: wypłaszczenie → ścianka (%)
export const SLOPE_SCALE = [[0, '#22C55E'], [15, '#A3E635'], [25, '#FACC15'], [35, '#F97316'], [45, '#EF4444'], [60, '#7C3AED']];
export function slopeColor(pct) {
  let c = SLOPE_SCALE[0][1];
  for (const [p, col] of SLOPE_SCALE) if (pct >= p) c = col;
  return c;
}
/** line-gradient z serii nachylenia (odcinki profilu równej długości). */
export function slopeGradient(series) {
  if (!series?.length) return ['interpolate', ['linear'], ['line-progress'], 0, '#0EA5E9', 1, '#0EA5E9'];
  const expr = ['interpolate', ['linear'], ['line-progress']];
  const n = series.length;
  series.forEach((pct, i) => expr.push(Math.min(1, (i + 0.5) / n), slopeColor(pct)));
  if (expr[3] !== 0) expr.splice(3, 0, 0, slopeColor(series[0]));
  return expr;
}

// ——— dla @rnmapbox/maps: paint/layout w camelCase ———
const camel = (k) => k.replace(/-([a-z])/g, (_, x) => x.toUpperCase());
/** Warstwa ze specyfikacji → { id, type, sourceID, sourceLayerID, filter, minZoomLevel, maxZoomLevel, style } dla komponentów rnmapbox. */
export function toRN(layer) {
  const style = {};
  for (const [k, v] of Object.entries(layer.paint || {})) style[camel(k)] = v;
  for (const [k, v] of Object.entries(layer.layout || {})) style[camel(k)] = v;
  return { id: layer.id, type: layer.type, sourceID: layer.source, sourceLayerID: layer['source-layer'], filter: layer.filter,
    minZoomLevel: layer.minzoom, maxZoomLevel: layer.maxzoom, style };
}
