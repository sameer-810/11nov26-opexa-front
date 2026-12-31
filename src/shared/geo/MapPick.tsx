import { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { colors } from '../designSystem';

type Point = { lat: number; lng: number };
type Props = {
  lat?: number | null; lng?: number | null;
  onPick?: (lat: number, lng: number) => void; // without it the map only shows
  circle?: (Point & { radiusM: number }) | null; // the area a person must be inside
  dots?: (Point & { color: string })[];
  height?: number; testID?: string;
};

const MUMBAI = { lat: 19.076, lng: 72.8777 };

// OpenFreeMap (free OpenStreetMap tiles, no key; it adds its own attribution) drawn by MapLibre in a frame; MapLibre
// is pinned by its integrity hash. The page and the frame talk by postMessage: the page sends what to draw, the frame
// sends back the spot tapped or the pin dragged.
const page = (lat: number, lng: number) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.css" integrity="sha256-qx5w1Z7EBGW65+cDDaLzzPKBM/1QLmK9WY7vut/XpzI=" crossorigin="">
<script src="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.js" integrity="sha256-6ZgdNFWrBbxJPxG37BYUjURFM1ci3B9I7/uKvM+Jbbk=" crossorigin=""></script>
<style>html,body,#m{height:100%;margin:0}</style></head><body><div id="m"></div><script>
var map = new maplibregl.Map({ container: 'm', style: 'https://tiles.openfreemap.org/styles/liberty', center: [${lng}, ${lat}], zoom: 10 });
map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
var pin = null, marks = [], framed = '', now = {};
function send(p) { parent.postMessage({ type: 'opexa-map-pick', lat: p.lat, lng: p.lng }, '*'); }
function ring(c) {
  var pts = [];
  for (var i = 0; i <= 64; i++) { var a = i / 64 * 2 * Math.PI; pts.push([c.lng + c.radiusM * Math.sin(a) / (111320 * Math.cos(c.lat * Math.PI / 180)), c.lat + c.radiusM * Math.cos(a) / 110540]); }
  return pts;
}
function draw() {
  var c = now.circle, area = { type: 'FeatureCollection', features: c ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(c)] } }] : [] };
  if (map.getSource('area')) map.getSource('area').setData(area);
  else if (map.isStyleLoaded()) {
    map.addSource('area', { type: 'geojson', data: area });
    map.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#2563eb', 'fill-opacity': 0.15 } });
    map.addLayer({ id: 'area-edge', type: 'line', source: 'area', paint: { 'line-color': '#2563eb', 'line-width': 2 } });
  }
  marks.forEach(function (m) { m.remove(); });
  marks = (now.dots || []).map(function (d) { return new maplibregl.Marker({ color: d.color }).setLngLat([d.lng, d.lat]).addTo(map); });
  if (now.pin) {
    if (!pin) { pin = new maplibregl.Marker({ draggable: now.pick }).setLngLat([now.pin.lng, now.pin.lat]).addTo(map); pin.on('dragend', function () { send(pin.getLngLat()); }); }
    else pin.setLngLat([now.pin.lng, now.pin.lat]);
  }
  // Move the view only when what it shows changes, not on every step of a live position.
  var key = JSON.stringify([now.pin, c, (now.dots || []).length]);
  if (key === framed) return;
  framed = key;
  var pts = (c ? ring(c) : []).concat((now.dots || []).map(function (d) { return [d.lng, d.lat]; }));
  if (now.pin) { map.jumpTo({ center: [now.pin.lng, now.pin.lat], zoom: Math.max(map.getZoom(), 15) }); return; }
  if (!pts.length) return;
  var box = pts.reduce(function (b, p) { return b.extend(p); }, new maplibregl.LngLatBounds(pts[0], pts[0]));
  map.fitBounds(box, { padding: 40, maxZoom: 17, duration: 0 });
}
map.on('load', draw);
map.on('click', function (e) { if (now.pick) send(e.lngLat); });
addEventListener('message', function (e) { if (e.data && e.data.type === 'opexa-map-set') { now = e.data; draw(); } });
</script></body></html>`;

export function MapPick({ lat, lng, onPick, circle, dots, height = 320, testID }: Props) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const has = lat != null && lng != null;
  const first = circle ?? (has ? { lat, lng } : dots?.[0] ?? MUMBAI);
  // Built once: later changes are sent to the map instead of reloading it.
  const doc = useMemo(() => page(first.lat, first.lng), []);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const state = JSON.stringify({ type: 'opexa-map-set', pick: Boolean(onPick), pin: has ? { lat, lng } : null, circle: circle ?? null, dots: dots ?? [] });
  const show = () => frame.current?.contentWindow?.postMessage(JSON.parse(state), '*');

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; lat?: number; lng?: number } | null;
      if (e.source !== frame.current?.contentWindow || d?.type !== 'opexa-map-pick' || typeof d.lat !== 'number' || typeof d.lng !== 'number') return;
      pickRef.current?.(d.lat, d.lng);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => { if (Platform.OS === 'web') show(); }, [state]);

  if (Platform.OS !== 'web') return onPick ? <Text style={styles.note}>The map opens in the web app. On the phone, use Find on map or your current location.</Text> : null;
  return (
    <iframe
      ref={frame}
      title="Map"
      srcDoc={doc}
      sandbox="allow-scripts allow-same-origin"
      data-testid={testID}
      onLoad={show}
      style={{ width: '100%', height, border: `1px solid ${colors.border}`, borderRadius: 12 }}
    />
  );
}

const styles = StyleSheet.create({ note: { fontSize: 13, color: colors.textMuted } });
