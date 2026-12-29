import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { AlertTriangle, Crosshair, Globe, Layers, Loader2, MapPin, Search } from 'lucide-react';
import { Button, Input } from '@/components/erp/ui';

type TileLayerKind = 'map' | 'satellite';

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface ProjectLocationMapProps {
  latitude: string;
  longitude: string;
  radiusMeters: string;
  onCoordinatesChange: (lat: string, lng: string) => void;
  onRadiusChange: (radius: string) => void;
}

const DEFAULT_PIN_ICON = L.icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';
const SAT_TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SAT_ATTRIBUTION = 'Tiles &copy; Esri';

const COORD_PAIR_RE = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

function parseValidCoords(latStr: string, lngStr: string): { lat: number; lng: number } | null {
  if (latStr.trim() === '' || lngStr.trim() === '') return null;
  const lat = Number(latStr);
  const lng = Number(lngStr);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function formatCoord(n: number): string {
  return n.toFixed(6);
}

export function ProjectLocationMap({
  latitude,
  longitude,
  radiusMeters,
  onCoordinatesChange,
  onRadiusChange,
}: ProjectLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  const [tileMode, setTileMode] = useState<TileLayerKind>('map');
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);

  const parsedCoords = parseValidCoords(latitude, longitude);
  const parsedRadius = (() => {
    const n = Number(radiusMeters);
    return Number.isFinite(n) && n >= 10 ? n : 200;
  })();

  const coordValidationError = (() => {
    const hasLat = latitude.trim() !== '';
    const hasLng = longitude.trim() !== '';
    if (hasLat !== hasLng) return 'Provide both latitude and longitude together.';
    if (!hasLat && !hasLng) return null;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) return 'Latitude must be between -90 and 90.';
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) return 'Longitude must be between -180 and 180.';
    return null;
  })();

  const radiusValidationError = (() => {
    if (radiusMeters.trim() === '') return 'Allowed attendance radius is required.';
    const n = Number(radiusMeters);
    if (!Number.isInteger(n) || n < 10 || n > 5000) {
      return 'Radius must be a whole number between 10 and 5000 meters.';
    }
    return null;
  })();

  const syncPinAndCircle = (lat: number, lng: number, radius: number, recenterZoom?: number) => {
    const map = mapRef.current;
    if (!map) return;

    if (!markerRef.current) {
      const marker = L.marker([lat, lng], { draggable: true, icon: DEFAULT_PIN_ICON }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setSelectedLabel(null);
        setLocationError(null);
        onCoordinatesChange(formatCoord(pos.lat), formatCoord(pos.lng));
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }

    if (!circleRef.current) {
      circleRef.current = L.circle([lat, lng], {
        radius,
        color: '#2563eb',
        fillColor: '#3b82f6',
        fillOpacity: 0.16,
        weight: 2,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng([lat, lng]);
      circleRef.current.setRadius(radius);
    }

    if (recenterZoom !== undefined) {
      map.setView([lat, lng], recenterZoom);
    } else {
      map.panTo([lat, lng]);
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCoords = parseValidCoords(latitude, longitude);
    const map = L.map(containerRef.current, {
      center: initialCoords ? [initialCoords.lat, initialCoords.lng] : [20, 0],
      zoom: initialCoords ? 16 : 2,
      zoomControl: true,
    });

    const layer = L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      setSelectedLabel(null);
      setLocationError(null);
      setSearchResults([]);
      onCoordinatesChange(formatCoord(e.latlng.lat), formatCoord(e.latlng.lng));
    });

    mapRef.current = map;
    tileLayerRef.current = layer;

    // Ensure proper tile sizing inside modal animations
    const timer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Map / Satellite tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const url = tileMode === 'satellite' ? SAT_TILE_URL : OSM_TILE_URL;
    const attribution = tileMode === 'satellite' ? SAT_ATTRIBUTION : OSM_ATTRIBUTION;
    tileLayerRef.current = L.tileLayer(url, { attribution, maxZoom: 19 }).addTo(map);
  }, [tileMode]);

  // Sync marker & radius circle when coordinates or radius change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!parsedCoords) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      if (circleRef.current) {
        map.removeLayer(circleRef.current);
        circleRef.current = null;
      }
      return;
    }

    const zoom = map.getZoom() < 12 ? 16 : undefined;
    syncPinAndCircle(parsedCoords.lat, parsedCoords.lng, parsedRadius, zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedCoords?.lat, parsedCoords?.lng, parsedRadius]);

  const handleSearch = async () => {
    const q = searchText.trim();
    if (!q) {
      setLocationError('Enter an address, city, place name or "lat, lng" coordinates to search.');
      return;
    }

    setLocationError(null);
    setSearchResults([]);

    const coordMatch = COORD_PAIR_RE.exec(q);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        setLocationError('Coordinates out of range. Latitude must be -90..90 and longitude -180..180.');
        return;
      }
      onCoordinatesChange(formatCoord(lat), formatCoord(lng));
      setSelectedLabel(`${formatCoord(lat)}, ${formatCoord(lng)}`);
      mapRef.current?.setView([lat, lng], 16);
      return;
    }

    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) {
        throw new Error(`Location search failed (${res.status})`);
      }
      const data = (await res.json()) as SearchResult[];
      if (!Array.isArray(data) || data.length === 0) {
        setLocationError(`No locations found for "${q}". Try a nearby city, landmark or coordinates.`);
        return;
      }
      if (data.length === 1) {
        selectSearchResult(data[0]);
      } else {
        setSearchResults(data);
      }
    } catch (err) {
      setLocationError(
        err instanceof Error
          ? `${err.message}. You can also click the map or enter Latitude/Longitude manually.`
          : 'Unable to search locations right now.',
      );
    } finally {
      setSearching(false);
    }
  };

  const selectSearchResult = (item: SearchResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    onCoordinatesChange(formatCoord(lat), formatCoord(lng));
    setSelectedLabel(item.display_name);
    setSearchResults([]);
    setLocationError(null);
    mapRef.current?.setView([lat, lng], 16);
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Browser geolocation is not supported on this device.');
      return;
    }
    setGeoLoading(true);
    setLocationError(null);
    setSearchResults([]);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        onCoordinatesChange(formatCoord(lat), formatCoord(lng));
        setSelectedLabel(`Current device location (±${Math.round(pos.coords.accuracy)}m)`);
        mapRef.current?.setView([lat, lng], 17);
        setGeoLoading(false);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Enable location access in browser settings or pick the site on the map.');
        } else if (err.code === err.TIMEOUT) {
          setLocationError('Timed out getting current location. Try again or search for the site address.');
        } else {
          setLocationError('Unable to determine your current location. Search for the site or click the map.');
        }
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Location Search bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Search address, city, place or coordinates"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-foreground"
          />
        </div>
        <Button type="button" variant="outline" icon={Search} loading={searching} onClick={() => void handleSearch()}>
          Search
        </Button>
      </div>

      {/* Search results dropdown */}
      {searchResults.length > 0 && (
        <div className="rounded-xl border border-border bg-card divide-y divide-border max-h-48 overflow-y-auto shadow-sm">
          {searchResults.map((item) => (
            <button
              key={item.place_id}
              type="button"
              onClick={() => selectSearchResult(item)}
              className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-muted/70 transition-colors flex items-start gap-2"
            >
              <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
              <span className="text-foreground">{item.display_name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Interactive Map + Map/Satellite Switcher */}
      <div className="relative rounded-xl border border-border overflow-hidden bg-muted/30">
        <div ref={containerRef} className="w-full h-[320px] sm:h-[360px] z-0" />
        <div className="absolute top-3 right-3 z-[400] inline-flex rounded-lg border border-border bg-card/95 backdrop-blur-sm p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => setTileMode('map')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tileMode === 'map' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Map
          </button>
          <button
            type="button"
            onClick={() => setTileMode('satellite')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tileMode === 'satellite' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Globe className="w-3.5 h-3.5" /> Satellite
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Click anywhere on the map or drag the pin to adjust the exact construction site location.</span>
        {selectedLabel && (
          <span className="text-primary font-medium truncate max-w-full" title={selectedLabel}>
            Selected: {selectedLabel}
          </span>
        )}
      </div>

      {locationError && (
        <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-xl px-3.5 py-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{locationError}</span>
        </div>
      )}

      {/* Coordinates + Use my current location + Allowed Attendance Radius */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
        <Input
          label="Latitude"
          type="number"
          step="any"
          min="-90"
          max="90"
          placeholder="e.g. 9.925200"
          value={latitude}
          onChange={(e) => {
            setSelectedLabel(null);
            onCoordinatesChange(e.target.value, longitude);
          }}
        />
        <Input
          label="Longitude"
          type="number"
          step="any"
          min="-180"
          max="180"
          placeholder="e.g. 78.119800"
          value={longitude}
          onChange={(e) => {
            setSelectedLabel(null);
            onCoordinatesChange(latitude, e.target.value);
          }}
        />
        <Button
          type="button"
          variant="outline"
          icon={geoLoading ? Loader2 : Crosshair}
          loading={geoLoading}
          onClick={handleUseCurrentLocation}
          className="w-full"
        >
          Use my current location
        </Button>
      </div>

      {coordValidationError && (
        <p className="text-xs text-destructive">{coordValidationError}</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start pt-1">
        <Input
          label="Allowed Attendance Radius (meters)"
          type="number"
          min="10"
          max="5000"
          step="1"
          required
          value={radiusMeters}
          onChange={(e) => onRadiusChange(e.target.value)}
          hint="Permitted check-in / check-out distance around the pinned site (10–5000m)."
        />
        {parsedCoords && (
          <div className="rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5 text-xs space-y-0.5 sm:mt-6">
            <p className="font-medium text-foreground">Geofence Preview Active</p>
            <p className="text-muted-foreground">
              Center: {parsedCoords.lat.toFixed(6)}, {parsedCoords.lng.toFixed(6)} · Radius: {parsedRadius}m
            </p>
          </div>
        )}
      </div>
      {radiusValidationError && (
        <p className="text-xs text-destructive">{radiusValidationError}</p>
      )}
    </div>
  );
}
