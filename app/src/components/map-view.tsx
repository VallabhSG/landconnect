import { useMemo } from 'react'
import type { ViewStyle } from 'react-native'
import { WebView } from 'react-native-webview'

export type MapMarker = { id: string, lat: number, lng: number, label?: string }
type Props = {
  markers?: MapMarker[]
  center?: { lat: number, lng: number } // also the initial pin when picking
  zoom?: number
  onPick?: (p: { lat: number, lng: number }) => void // set = tap-to-pick mode
  onMarkerPress?: (id: string) => void
  style?: ViewStyle
}

// Leaflet + OpenStreetMap tiles in a WebView: no API key, same on iOS and Android. The baseUrl gives tile
// requests a Referer, which OSM's tile policy asks for.
export function MapView({ markers = [], center, zoom = 14, onPick, onMarkerPress, style }: Props) {
  const config = JSON.stringify({ markers, center, zoom, pick: !!onPick }).replace(/</g, '\\u003c') // safe inside <script>
  const html = useMemo(() => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{margin:0;height:100%}.leaflet-tooltip{font:600 12px system-ui;padding:2px 6px}</style>
</head><body><div id="map"></div><script>
const cfg = ${config};
const send = m => window.ReactNativeWebView.postMessage(JSON.stringify(m));
const map = L.map('map', { zoomControl: false, attributionControl: true });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);
const pins = cfg.markers.map(m => {
  const marker = L.marker([m.lat, m.lng]).addTo(map).on('click', () => send({ type: 'marker', id: m.id }));
  if (m.label) marker.bindTooltip(m.label, { permanent: true, direction: 'top', offset: [-15, -12] });
  return marker;
});
if (cfg.center) map.setView([cfg.center.lat, cfg.center.lng], cfg.zoom);
else if (pins.length) map.fitBounds(L.featureGroup(pins).getBounds().pad(0.3), { maxZoom: 14 });
else map.setView([20.59, 78.96], 5); // India
if (cfg.pick) {
  let pin = cfg.center ? L.marker([cfg.center.lat, cfg.center.lng]).addTo(map) : null;
  map.on('click', e => {
    pin ? pin.setLatLng(e.latlng) : (pin = L.marker(e.latlng).addTo(map));
    send({ type: 'pick', lat: e.latlng.lat, lng: e.latlng.lng });
  });
}
</script></body></html>`, [config])

  return (
    <WebView
      style={style}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://github.com/VallabhSG/landconnect' }}
      onMessage={e => {
        const msg = JSON.parse(e.nativeEvent.data)
        if (msg.type === 'pick') onPick?.({ lat: msg.lat, lng: msg.lng })
        if (msg.type === 'marker') onMarkerPress?.(msg.id)
      }}
    />
  )
}
