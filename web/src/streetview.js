// Street View mode: Google's own panorama viewer (arrows, links) on top, a map with the blue coverage lines below.
// Google's terms only allow Street View inside Google's viewer, so this is an overlay, not part of the 3D scene.
// Needs the "Maps JavaScript API" enabled for the Google key (Google Cloud console -> APIs).

import { StreetDriveEngine } from './street-engine.js';
import { StreetCockpit } from './street-cockpit.js';

let loading = null;

export function loadMaps(key) {
  if (window.google && window.google.maps && window.google.maps.StreetViewPanorama) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const fail = (m) => { loading = null; reject(new Error(m)); };
    window.__dfwMapsReady = () => resolve();
    window.gm_authFailure = () => fail('Google rejected the key: enable "Maps JavaScript API" for it (and allow this app)');
    const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&v=weekly&callback=__dfwMapsReady';
    s.async = true; s.onerror = () => fail('Could not load Google Maps (offline?)');
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.google && window.google.maps && window.google.maps.StreetViewPanorama)) fail('Google Maps timed out'); }, 20000);
  });
  return loading;
}

/** find two numbers "lat, lon" in text (also works on a pasted Google Maps link with @lat,lon) */
export function parseLatLon(text) {
  const t = String(text || '');
  const at = t.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const m = at || t.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export class StreetView {
  /** @param els {root, pano, map, msg} DOM elements; @param cb {onChange(lat,lon)} */
  constructor(els, cb = {}) {
    this.el = els; this.cb = cb; this.pano = null; this.map = null; this.marker = null; this.svc = null;
    this.last = null; this.isOpen = false;
    this.engine = new StreetDriveEngine(() => this.pano, (state) => this.cb.onDriveHud && this.cb.onDriveHud(state));
    this.cockpit = new StreetCockpit(this.el.root);
  }

  say(t) { this.el.msg.textContent = t || ''; this.el.msg.style.display = t ? 'block' : 'none'; }

  async open(lat, lon, key) {
    this.isOpen = true; this.el.root.classList.remove('hidden'); this.say('Loading Street View…');
    try { await loadMaps(key); } catch (e) { this.say(e.message); return false; }
    return this.go(lat, lon);
  }

  async go(lat, lon) {
    const g = window.google.maps, here = { lat, lng: lon };
    if (!this.svc) this.svc = new g.StreetViewService();
    if (!this.map) {
      // Keep the map host compact regardless of Google Maps internal sizing.
      Object.assign(this.el.map.style, {
        position: 'absolute', left: '10px', right: 'auto', top: 'auto', bottom: '72px',
        width: '88px', height: '88px', minWidth: '88px', minHeight: '88px',
        maxWidth: '88px', maxHeight: '88px', zIndex: '8', overflow: 'hidden',
      });
      this.map = new g.Map(this.el.map, { center: here, zoom: 17, disableDefaultUI: true, gestureHandling: 'greedy', clickableIcons: false, keyboardShortcuts: false, mapTypeControl: false, streetViewControl: false, fullscreenControl: false });
      new g.StreetViewCoverageLayer().setMap(this.map);
      this.marker = new g.Marker({ map: this.map, position: here, icon: { path: g.SymbolPath.CIRCLE, scale: 5, fillColor: '#1a73e8', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
      this.map.addListener('click', (e) => this._pick(e.latLng));
      // Google Maps can measure a zero/old size when the driving overlay has just opened.
      // Re-measure after layout, then restore the selected location so the mini-map paints correctly.
      requestAnimationFrame(() => {
        if (!this.map || !this.isOpen) return;
        g.event.trigger(this.map, 'resize');
        this.map.setCenter(here);
      });
    } else { this.map.setCenter(here); this.marker.setPosition(here); }
    const r = await this.svc.getPanorama({ location: here, radius: 250, preference: 'nearest', source: 'outdoor' }).catch(() => null);
    if (!r || !r.data || !r.data.location) { this.say('No Street View within 250 m — tap a blue line on the map'); return false; }
    this.say('');
    if (!this.pano) {
      this.pano = new g.StreetViewPanorama(this.el.pano, {
        pano: r.data.location.pano, pov: { heading: 0, pitch: 0 }, zoom: 0, addressControl: false, fullscreenControl: false, motionTracking: false,
        motionTrackingControl: false, zoomControl: false, panControl: false, enableCloseButton: false, linksControl: false, clickToGo: false, showRoadLabels: true,
      });
      this.pano.addListener('position_changed', () => this._moved());
    } else this.pano.setPano(r.data.location.pano);
    this._moved();
    return true;
  }

  _moved() {
    const p = this.pano && this.pano.getPosition(); if (!p) return;
    this.last = { lat: p.lat(), lon: p.lng() };
    if (this.map) { this.map.panTo(p); this.marker.setPosition(p); }
    this.cb.onChange && this.cb.onChange(this.last.lat, this.last.lon);
  }

  async _pick(latLng) {
    const r = await this.svc.getPanorama({ location: latLng, radius: 60 }).catch(() => null);
    if (r && r.data && r.data.location && this.pano) this.pano.setPano(r.data.location.pano);
  }

  /** Hold the accelerator to move between mapped Street View checkpoints. */
  driveStart() { if (!this.pano) return; this.engine.start(); }
  driveStop() { this.engine.stop(); }
  setInput(input) { this.engine.setInput(input); }
  async toggleCockpit() {
    try {
      if (!this.cockpit.active) await this.cockpit.open();
      const mode = this.cockpit.toggleView();
      return mode === 'cockpit';
    } catch (error) {
      this.say('Car view unavailable: ' + (error.message || error));
      return false;
    }
  }

  close() { this.engine.reset(); this.cockpit.close(); this.isOpen = false; this.el.root.classList.add('hidden'); }
}
