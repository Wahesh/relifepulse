/**
 * ReliefPulse - Interactive GIS Map Engine with Mapbox Integration (v2.7)
 * Supports Optional Map Pinning, Freeform Text Locations, Satellite, and Tactical Layers
 */

const MapEngine = {
  // Mapbox Access Token (Dynamically loaded from server config, localStorage, or UI)
  MAPBOX_TOKEN: localStorage.getItem('reliefpulse_mapbox_token') || '',

  // Active Mapbox Style: 'satellite-streets-v12', 'dark-v11', 'streets-v12'
  currentStyle: localStorage.getItem('reliefpulse_map_style') || 'dark-v11',

  mainMap: null,
  pickerMap: null,
  detailMiniMap: null,
  mainTileLayer: null,
  pickerTileLayer: null,
  detailTileLayer: null,
  markersLayer: null,
  tentativeLayer: null,
  pickerMarker: null,
  pickerRadiusCircle: null,
  detailMarker: null,
  detailCircle: null,

  DEFAULT_CENTER: [27.9150, 85.1636], // Bidur Municipality, Nuwakot, Nepal
  DEFAULT_ZOOM: 13,

  getTileUrl(style = this.currentStyle) {
    const token = this.MAPBOX_TOKEN ? this.MAPBOX_TOKEN.trim() : '';
    const isValidMapboxToken = token && token.startsWith('pk.') && !token.includes('YOUR_MAPBOX');

    if (isValidMapboxToken) {
      return {
        url: `https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/{z}/{x}/{y}?access_token=${token}`,
        options: {
          attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          tileSize: 512,
          zoomOffset: -1,
          maxZoom: 22
        }
      };
    }

    return {
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      options: {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19
      }
    };
  },

  setMapboxToken(token, showToast = true) {
    if (!token) return;
    const cleanToken = token.trim();
    if (!cleanToken.startsWith('pk.')) return;
    const isNew = this.MAPBOX_TOKEN !== cleanToken;
    this.MAPBOX_TOKEN = cleanToken;
    localStorage.setItem('reliefpulse_mapbox_token', cleanToken);
    if (isNew) {
      this.refreshTileLayers();
      if (showToast && window.Toast) Toast.success('Mapbox Satellite & Vector Layers activated!');
    }
  },

  setMapStyle(styleName) {
    this.currentStyle = styleName;
    localStorage.setItem('reliefpulse_map_style', styleName);
    this.refreshTileLayers();
  },

  refreshTileLayers() {
    const { url, options } = this.getTileUrl(this.currentStyle);

    if (this.mainMap && this.mainTileLayer) {
      this.mainMap.removeLayer(this.mainTileLayer);
      this.mainTileLayer = L.tileLayer(url, options).addTo(this.mainMap);
    }
    if (this.pickerMap && this.pickerTileLayer) {
      this.pickerMap.removeLayer(this.pickerTileLayer);
      this.pickerTileLayer = L.tileLayer(url, options).addTo(this.pickerMap);
    }
    if (this.detailMiniMap && this.detailTileLayer) {
      this.detailMiniMap.removeLayer(this.detailTileLayer);
      this.detailTileLayer = L.tileLayer(url, options).addTo(this.detailMiniMap);
    }
  },

  initMainMap(containerId = 'mainMap') {
    if (this.mainMap) return;

    const container = document.getElementById(containerId);
    if (!container) return;

    this.mainMap = L.map(containerId, {
      center: this.DEFAULT_CENTER,
      zoom: this.DEFAULT_ZOOM,
      zoomControl: true
    });

    const { url, options } = this.getTileUrl(this.currentStyle);
    this.mainTileLayer = L.tileLayer(url, options).addTo(this.mainMap);

    this.markersLayer = L.layerGroup().addTo(this.mainMap);
    this.tentativeLayer = L.layerGroup().addTo(this.mainMap);

    setTimeout(() => {
      this.mainMap.invalidateSize();
    }, 200);
  },

  renderMarkers(needsList = []) {
    if (!this.mainMap || !this.markersLayer) return;

    this.markersLayer.clearLayers();
    this.tentativeLayer.clearLayers();

    if (!needsList || needsList.length === 0) return;

    const bounds = [];

    needsList.forEach(need => {
      if (!need.latitude || !need.longitude) return;

      const lat = parseFloat(need.latitude);
      const lng = parseFloat(need.longitude);

      if (isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0) || Math.abs(lat) < 0.001) return;

      bounds.push([lat, lng]);

      const getCategoryCode = (cat) => {
        switch(cat) {
          case 'lights': return 'PWR';
          case 'food': return 'RAT';
          case 'rescue': return 'MED';
          case 'shelter': return 'SHL';
          case 'items': return 'SUP';
          case 'sanitation': return 'SAN';
          case 'volunteers': return 'VOL';
          default: return 'LOG';
        }
      };

      const urgencyClass = (need.urgency || 'HIGH').toLowerCase();
      const statusClass = (need.status || 'OPEN').toLowerCase();
      const isFulfilled = need.status === 'FULFILLED';
      const isDispatched = need.dispatch_status === 'DISPATCHED_EN_ROUTE';

      let pinModifier = urgencyClass;
      if (isFulfilled) pinModifier = 'fulfilled';
      else if (isDispatched) pinModifier = 'high';

      const pinHtml = `
        <div class="custom-map-pin pin-${pinModifier}">
          <div class="pin-head">
            <span class="pin-icon-inner" style="font-size: 10px; font-weight: 800; font-family: var(--font-mono, monospace);">${getCategoryCode(need.category)}</span>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        html: pinHtml,
        className: '',
        iconSize: [32, 32],
        iconAnchor: [16, 32],
        popupAnchor: [0, -32]
      });

      const marker = L.marker([lat, lng], { icon: customIcon });

      // Tentative Perimeter Radius
      if (need.location_precision === 'TENTATIVE_500' || need.location_precision === 'TENTATIVE_2000') {
        const radiusMeters = need.location_precision === 'TENTATIVE_2000' ? 2000 : 500;
        const circle = L.circle([lat, lng], {
          radius: radiusMeters,
          color: '#38bdf8',
          weight: 1.5,
          dashArray: '5, 5',
          fillColor: '#0284c7',
          fillOpacity: 0.12
        });
        circle.bindTooltip(`Tentative Perimeter (±${radiusMeters >= 1000 ? (radiusMeters/1000)+'km' : radiusMeters+'m'})`, {
          permanent: false,
          direction: 'top'
        });
        this.tentativeLayer.addLayer(circle);
      }

      // Popup content card
      const popupContent = `
        <div class="map-popup-card">
          <div class="popup-top-row">
            <span class="urgency-badge ${urgencyClass}">${need.urgency}</span>
            <span class="status-badge ${statusClass}">${(need.status || 'OPEN').replace('_', ' ')}</span>
          </div>
          <h4 class="popup-title">${this.escapeHtml(need.title)}</h4>
          <p class="popup-desc">${this.escapeHtml(need.description)}</p>
          <div class="popup-location">
            <span>${this.escapeHtml(need.location_address || 'Field Location')}</span>
          </div>
          <button class="popup-action-btn" onclick="NeedDetail.open(${need.id})">
            Open Assessment & Dispatch Details →
          </button>
        </div>
      `;

      marker.bindPopup(popupContent, { maxWidth: 300 });
      this.markersLayer.addLayer(marker);
    });

    if (bounds.length > 0) {
      try {
        this.mainMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      } catch (e) {
        console.warn('fitBounds error', e);
      }
    }
  },

  fitBounds() {
    if (!this.mainMap || !this.markersLayer) return;
    const layers = this.markersLayer.getLayers();
    if (layers.length === 0) {
      this.mainMap.setView(this.DEFAULT_CENTER, this.DEFAULT_ZOOM);
      return;
    }
    const group = L.featureGroup(layers);
    this.mainMap.fitBounds(group.getBounds(), { padding: [40, 40], maxZoom: 15 });
  },

  initPickerMap(containerId = 'pickerMap', initialCoords = null, prefix = 'form') {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (this.pickerMap) {
      try {
        this.pickerMap.remove();
      } catch (e) {}
      this.pickerMap = null;
      this.pickerMarker = null;
      this.pickerRadiusCircle = null;
    }

    if (container._leaflet_id) {
      delete container._leaflet_id;
      container.innerHTML = '';
    }

    this.activePickerPrefix = prefix;
    const centerCoords = initialCoords || this.DEFAULT_CENTER;

    try {
      this.pickerMap = L.map(containerId, {
        center: centerCoords,
        zoom: 13,
        zoomControl: true
      });

      const { url, options } = this.getTileUrl(this.currentStyle);
      this.pickerTileLayer = L.tileLayer(url, options).addTo(this.pickerMap);

      // If initial coordinates were explicitly supplied, pin them
      if (initialCoords && initialCoords[0] && initialCoords[1]) {
        this.setPickerCoordinates(initialCoords[0], initialCoords[1], prefix);
      }

      this.pickerMap.on('click', (e) => {
        const { lat, lng } = e.latlng;
        this.setPickerCoordinates(lat, lng, prefix);
      });

      setTimeout(() => {
        if (this.pickerMap) this.pickerMap.invalidateSize();
      }, 250);
    } catch (err) {
      console.warn('Leaflet picker init error:', err);
    }
  },

  clearPickerPin(prefix = (this.activePickerPrefix || 'form')) {
    if (this.pickerMap) {
      if (this.pickerMarker) {
        this.pickerMap.removeLayer(this.pickerMarker);
        this.pickerMarker = null;
      }
      if (this.pickerRadiusCircle) {
        this.pickerMap.removeLayer(this.pickerRadiusCircle);
        this.pickerRadiusCircle = null;
      }
    }

    const latInput = document.getElementById(`${prefix}Lat`);
    const lngInput = document.getElementById(`${prefix}Lng`);
    const coordsDisplay = document.getElementById(`${prefix}CoordsDisplay`);

    if (latInput) latInput.value = '';
    if (lngInput) lngInput.value = '';
    if (coordsDisplay) coordsDisplay.value = '';
    if (window.Toast) Toast.info('GPS pin cleared. Location will use text address only.');
  },

  updatePickerInputs(lat, lng, prefix = (this.activePickerPrefix || 'form')) {
    const latInput = document.getElementById(`${prefix}Lat`);
    const lngInput = document.getElementById(`${prefix}Lng`);
    const coordsDisplay = document.getElementById(`${prefix}CoordsDisplay`);

    const formattedLat = parseFloat(lat).toFixed(5);
    const formattedLng = parseFloat(lng).toFixed(5);

    if (latInput) latInput.value = formattedLat;
    if (lngInput) lngInput.value = formattedLng;
    if (coordsDisplay) coordsDisplay.value = `${formattedLat}, ${formattedLng}`;
  },

  updatePickerRadius(lat = null, lng = null, prefix = (this.activePickerPrefix || 'form')) {
    if (!this.pickerMap || !this.pickerMarker) return;

    if (!lat || !lng) {
      const pos = this.pickerMarker.getLatLng();
      lat = pos.lat;
      lng = pos.lng;
    }

    const precisionSelect = document.getElementById(`${prefix}LocationPrecision`);
    const precision = precisionSelect ? precisionSelect.value : 'TENTATIVE_500';

    if (this.pickerRadiusCircle) {
      this.pickerMap.removeLayer(this.pickerRadiusCircle);
      this.pickerRadiusCircle = null;
    }

    if (precision === 'TENTATIVE_500' || precision === 'TENTATIVE_2000') {
      const radius = precision === 'TENTATIVE_2000' ? 2000 : 500;
      this.pickerRadiusCircle = L.circle([lat, lng], {
        radius: radius,
        color: '#38bdf8',
        weight: 1.5,
        dashArray: '5, 5',
        fillColor: '#0284c7',
        fillOpacity: 0.15
      }).addTo(this.pickerMap);
    }
  },

  setPickerCoordinates(lat, lng, prefix = (this.activePickerPrefix || 'form')) {
    if (!this.pickerMap) return;

    if (!this.pickerMarker) {
      this.pickerMarker = L.marker([lat, lng], { draggable: true }).addTo(this.pickerMap);
      this.pickerMarker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        this.updatePickerInputs(pos.lat, pos.lng, prefix);
        this.updatePickerRadius(pos.lat, pos.lng, prefix);
      });
    } else {
      this.pickerMarker.setLatLng([lat, lng]);
    }

    this.updatePickerInputs(lat, lng, prefix);
    this.updatePickerRadius(lat, lng, prefix);
  },

  async searchAndPinLocation(query, prefix = (this.activePickerPrefix || 'form'), autoZoom = 14) {
    if (!query || typeof query !== 'string') return null;
    const cleanQuery = query.trim();
    if (cleanQuery.length < 2) return null;

    const token = this.MAPBOX_TOKEN ? this.MAPBOX_TOKEN.trim() : '';
    const isValidMapboxToken = token && token.startsWith('pk.') && !token.includes('YOUR_MAPBOX');

    // 1. Mapbox Geocoding (Prioritize Nepal / Nuwakot Proximity)
    if (isValidMapboxToken) {
      try {
        const proximity = `${this.DEFAULT_CENTER[1]},${this.DEFAULT_CENTER[0]}`; // lng, lat
        const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(cleanQuery)}.json?access_token=${token}&country=NP&proximity=${proximity}&limit=1`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data && data.features && data.features.length > 0) {
            const feat = data.features[0];
            const lng = feat.center[0];
            const lat = feat.center[1];
            this.setPickerCoordinates(lat, lng, prefix);
            if (this.pickerMap) {
              this.pickerMap.setView([lat, lng], autoZoom);
            }
            if (window.Toast) {
              Toast.info(`📍 Map pin placed at: ${feat.text || feat.place_name}`);
            }
            return { lat, lng, place_name: feat.place_name };
          }
        }
      } catch (err) {
        console.warn('Mapbox forward geocode error, checking OSM:', err);
      }
    }

    // 2. OpenStreetMap Nominatim Fallback
    try {
      const searchTarget = cleanQuery.toLowerCase().includes('nepal') ? cleanQuery : `${cleanQuery}, Nuwakot, Nepal`;
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchTarget)}&countrycodes=np&limit=1`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const lat = parseFloat(data[0].lat);
          const lng = parseFloat(data[0].lon);
          this.setPickerCoordinates(lat, lng, prefix);
          if (this.pickerMap) {
            this.pickerMap.setView([lat, lng], autoZoom);
          }
          if (window.Toast) {
            Toast.info(`📍 Map pin placed at: ${data[0].display_name.split(',')[0]}`);
          }
          return { lat, lng, place_name: data[0].display_name };
        }
      }
    } catch (err) {
      console.warn('Nominatim geocoding error:', err);
    }

    return null;
  },

  initDetailMiniMap(containerId = 'detailMiniMap', lat, lng, precision = 'EXACT') {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (this.detailMiniMap) {
      try {
        this.detailMiniMap.remove();
      } catch (e) {}
      this.detailMiniMap = null;
      this.detailMarker = null;
      this.detailCircle = null;
    }

    if (container._leaflet_id) {
      delete container._leaflet_id;
      container.innerHTML = '';
    }

    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);

    if (!lat || !lng || isNaN(latNum) || isNaN(lngNum) || (latNum === 0 && lngNum === 0) || Math.abs(latNum) < 0.001) {
      container.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; min-height: 180px; background: rgba(15, 23, 42, 0.7); border: 1px dashed #243452; border-radius: 8px; color: var(--text-muted); font-size: 0.82rem; text-align: center; padding: 1rem;">
          <span style="font-size: 1.5rem; margin-bottom: 6px;">📍</span>
          <strong>No GPS Coordinates Pinned</strong>
          <span style="font-size: 0.75rem; margin-top: 4px;">Refer to the text address and route notes provided by the requester.</span>
        </div>
      `;
      return;
    }

    try {
      this.detailMiniMap = L.map(containerId, {
        center: [latNum, lngNum],
        zoom: 14,
        zoomControl: false,
        attributionControl: false
      });

      const { url, options } = this.getTileUrl(this.currentStyle);
      this.detailTileLayer = L.tileLayer(url, options).addTo(this.detailMiniMap);

      this.detailMarker = L.marker([lat, lng]).addTo(this.detailMiniMap);

      if (precision === 'TENTATIVE_500' || precision === 'TENTATIVE_2000') {
        const radius = precision === 'TENTATIVE_2000' ? 2000 : 500;
        this.detailCircle = L.circle([lat, lng], {
          radius: radius,
          color: '#38bdf8',
          weight: 1.5,
          dashArray: '5, 5',
          fillColor: '#0284c7',
          fillOpacity: 0.15
        }).addTo(this.detailMiniMap);
      }

      setTimeout(() => {
        if (this.detailMiniMap) this.detailMiniMap.invalidateSize();
      }, 250);
    } catch (err) {
      console.warn('Detail mini map init error:', err);
    }
  },

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[m]);
  }
};

window.MapEngine = MapEngine;
