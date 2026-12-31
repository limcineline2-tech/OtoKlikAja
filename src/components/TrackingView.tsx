import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  Crosshair,
  MessageCircle,
  Navigation,
  Phone,
  Play,
  Route as RouteIcon,
} from 'lucide-react';
import {
  MANADO_DEFAULT_ROUTE,
  resolveManadoLandmark,
} from '../data/fleetData';
import {
  Booking,
  DRIVER_STATUS_LABELS,
  DriverLocation,
} from '../types';
import { formatDateTime } from '../utils/format';
import { buildWhatsappUrl } from '../utils/whatsapp';
import { adminAdvanceDriverStep } from '../services/firestoreService';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface MapPolylineLike {
  setMap: (map: unknown | null) => void;
  getMap: () => unknown | null;
  setOptions: (options: {
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
  }) => void;
}

interface ComputedRouteLike {
  createPolylines: () => MapPolylineLike[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface ComputeRoutesResponseLike {
  routes?: ComputedRouteLike[];
}

type ComputeRoutesPromise = Promise<ComputeRoutesResponseLike>;

interface RoutesLibraryLike {
  Route: {
    computeRoutes: (request: {
      origin: { lat: number; lng: number };
      destination: { lat: number; lng: number };
      travelMode: string;
      fields: string[];
    }) => ComputeRoutesPromise;
  };
}

interface GeocoderResultLike {
  geometry?: { location?: { lat: () => number; lng: () => number } };
}

interface GeocoderLike {
  geocode: (
    request: { address: string; region?: string },
    callback?: (results: GeocoderResultLike[] | null, status: string) => void
  ) => Promise<{ results?: GeocoderResultLike[] }>;
}

interface GeocodingLibraryLike {
  Geocoder: new () => GeocoderLike;
}

const BookingAddressGeocoder: React.FC<{
  pickupAddress: string;
  destAddress: string;
  onResolved: (coords: {
    pickup?: { lat: number; lng: number };
    dest?: { lat: number; lng: number };
  }) => void;
}> = ({ pickupAddress, destAddress, onResolved }) => {
  const geocodingLib = useMapsLibrary('geocoding') as unknown as GeocodingLibraryLike | null;
  const lastKeyRef = useRef<string>('');
  const onResolvedRef = useRef(onResolved);
  onResolvedRef.current = onResolved;

  useEffect(() => {
    if (!geocodingLib) return;
    const key = `${pickupAddress.trim()}||${destAddress.trim()}`;
    if (!pickupAddress.trim() && !destAddress.trim()) return;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;

    let cancelled = false;
    const geocoder = new geocodingLib.Geocoder();
    const formatQuery = (raw: string) =>
      /manado|tomohon|bitung|tondano|minahasa|likupang|sulawesi/i.test(raw)
        ? `${raw}, Indonesia`
        : `${raw}, Manado, Sulawesi Utara, Indonesia`;

    const resolveOne = async (raw: string): Promise<{ lat: number; lng: number } | undefined> => {
      if (!raw.trim()) return undefined;
      try {
        const res = await geocoder.geocode({ address: formatQuery(raw.trim()), region: 'id' });
        const loc = res.results?.[0]?.geometry?.location;
        if (loc) return { lat: loc.lat(), lng: loc.lng() };
      } catch {
        // Fallback to Manado landmark resolver outside
      }
      return undefined;
    };

    void Promise.all([resolveOne(pickupAddress), resolveOne(destAddress)]).then(
      ([pickup, dest]) => {
        if (!cancelled && (pickup || dest)) {
          onResolvedRef.current({ pickup, dest });
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [geocodingLib, pickupAddress, destAddress]);

  return null;
};

const LiveRoutePolyline: React.FC<{
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  onMeta?: (distanceKm: string, durationMin: number) => void;
}> = ({ originLat, originLng, destLat, destLng, onMeta }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibraryLike | null;
  const polylinesRef = useRef<MapPolylineLike[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onMetaRef = useRef(onMeta);
  onMetaRef.current = onMeta;

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then((res: ComputeRoutesResponseLike) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        const route = res.routes?.[0];
        if (!route) return;

        const newPolylines = route.createPolylines();
        newPolylines.forEach((poly: MapPolylineLike) => {
          poly.setOptions({
            strokeColor: '#0f766e',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          poly.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.viewport) {
          map.fitBounds(route.viewport as Parameters<typeof map.fitBounds>[0], 60);
        }
        if (onMetaRef.current && typeof route.distanceMeters === 'number') {
          const km = (route.distanceMeters / 1000).toFixed(1);
          const min = Math.max(1, Math.round((route.durationMillis || 0) / 60000));
          onMetaRef.current(km, min);
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        const msg = String(error);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Route calculation failed:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

const MapRecenterController: React.FC<{
  targetLat: number;
  targetLng: number;
  focusKey: string;
  recenterSignal: number;
}> = ({ targetLat, targetLng, focusKey, recenterSignal }) => {
  const map = useMap();
  const lastFocusRef = useRef<string>(focusKey);
  const lastSignalRef = useRef<number>(recenterSignal);

  useEffect(() => {
    if (!map) return;
    const focusChanged = lastFocusRef.current !== focusKey;
    const signalChanged = lastSignalRef.current !== recenterSignal;
    if (!focusChanged && !signalChanged) return;
    lastFocusRef.current = focusKey;
    lastSignalRef.current = recenterSignal;
    map.panTo({ lat: targetLat, lng: targetLng });
  }, [map, targetLat, targetLng, focusKey, recenterSignal]);

  return null;
};

interface TrackingViewProps {
  bookings: Booking[];
  driverLocations: Record<string, DriverLocation>;
  selectedBookingId: string | null;
  onSelectBookingId: (id: string) => void;
  isAdmin: boolean;
  userSignedIn: boolean;
  onSignIn: () => void;
  onGoToFleet: () => void;
}

export const TrackingView: React.FC<TrackingViewProps> = ({
  bookings,
  driverLocations,
  selectedBookingId,
  onSelectBookingId,
  isAdmin,
  userSignedIn,
  onSignIn,
  onGoToFleet,
}) => {
  const [previewStep, setPreviewStep] = useState(1);
  const [routeDistance, setRouteDistance] = useState<string>('');
  const [routeDuration, setRouteDuration] = useState<number | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [resolvedMapCoords, setResolvedMapCoords] = useState<{
    bookingId: string;
    pickup?: { lat: number; lng: number };
    dest?: { lat: number; lng: number };
  } | null>(null);

  const activeBooking =
    bookings.find((b) => b.id === selectedBookingId) ||
    bookings.find((b) => b.status !== 'cancelled') ||
    bookings[0] ||
    null;

  const liveLoc = activeBooking ? driverLocations[activeBooking.id] : null;
  const preset = MANADO_DEFAULT_ROUTE;
  const fallbackPt = preset.waypoints[Math.min(previewStep, preset.waypoints.length - 1)];

  const bookingResolved =
    activeBooking && resolvedMapCoords?.bookingId === activeBooking.id
      ? resolvedMapCoords
      : null;
  const landmarkPickup = activeBooking ? resolveManadoLandmark(activeBooking.pickupLocation) : null;
  const landmarkDest = activeBooking ? resolveManadoLandmark(activeBooking.dropoffLocation) : null;

  const pickupLat =
    bookingResolved?.pickup?.lat ??
    landmarkPickup?.lat ??
    (liveLoc && liveLoc.pickupLat > -2 ? liveLoc.pickupLat : preset.pickup.lat);
  const pickupLng =
    bookingResolved?.pickup?.lng ??
    landmarkPickup?.lng ??
    (liveLoc && liveLoc.pickupLng > 120 ? liveLoc.pickupLng : preset.pickup.lng);
  const destLat =
    bookingResolved?.dest?.lat ??
    landmarkDest?.lat ??
    (liveLoc && liveLoc.destLat > -2 ? liveLoc.destLat : preset.dest.lat);
  const destLng =
    bookingResolved?.dest?.lng ??
    landmarkDest?.lng ??
    (liveLoc && liveLoc.destLng > 120 ? liveLoc.destLng : preset.dest.lng);

  const hasValidLiveLatLng = Boolean(liveLoc && liveLoc.lat > -2 && liveLoc.lng > 120);
  const driverLat = hasValidLiveLatLng && liveLoc
    ? liveLoc.lat
    : activeBooking
      ? pickupLat
      : fallbackPt.lat;
  const driverLng = hasValidLiveLatLng && liveLoc
    ? liveLoc.lng
    : activeBooking
      ? pickupLng
      : fallbackPt.lng;

  const currentStatusText = liveLoc
    ? DRIVER_STATUS_LABELS[liveLoc.status]
    : previewStep === 0
      ? 'Kurir menuju lokasi'
      : previewStep === preset.waypoints.length - 1
        ? 'Pengantaran selesai'
        : 'Dalam pengantaran (Pratinjau Rute)';

  const etaDisplay = liveLoc
    ? `${liveLoc.etaMinutes} menit`
    : routeDuration
      ? `${routeDuration} menit`
      : `${Math.max(4, (preset.waypoints.length - 1 - previewStep) * 6)} menit`;

  const speedDisplay = liveLoc ? `${liveLoc.speedKmh} km/j` : '38 km/j';
  const driverNameDisplay = liveLoc?.driverName || activeBooking?.driverName || 'Budi Santoso';
  const driverPhoneDisplay = liveLoc?.driverPhone || activeBooking?.driverPhone || '081290112233';
  const vehicleLabel = activeBooking
    ? `${activeBooking.vehicleName} · ${activeBooking.vehiclePlate}`
    : 'Pengantaran Manado & Sekitarnya';

  const handleAdvanceStep = async () => {
    if (liveLoc && isAdmin && activeBooking) {
      setAdvancing(true);
      try {
        await adminAdvanceDriverStep({
          ...liveLoc,
          pickupLat,
          pickupLng,
          destLat,
          destLng,
        });
      } finally {
        setAdvancing(false);
      }
      return;
    }
    setPreviewStep((prev) => (prev + 1) % preset.waypoints.length);
  };

  if (!userSignedIn || !isAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
          <Navigation className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Mode Lacak Khusus Administrator
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {userSignedIn
            ? 'Fitur pelacakan posisi kurir pengantaran secara real-time hanya dapat diakses oleh akun administrator SewaKlikAja (limcineline2@gmail.com).'
            : 'Silakan masuk menggunakan akun administrator (limcineline2@gmail.com) untuk membuka peta pelacakan pengantaran barang secara real-time.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {!userSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              Masuk sebagai Admin
            </button>
          )}
          <button
            type="button"
            onClick={onGoToFleet}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Pelacakan Pengantaran (Admin)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {activeBooking
              ? `Memantau pengantaran ${activeBooking.bookingCode} secara langsung dari database.`
              : 'Pratinjau koridor pengantaran — pilih pesanan masuk untuk memantau posisi kurir.'}
          </p>
        </div>

      </div>

      {/* Main Split: Live Map + Driver Telemetry Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8">
          <div className="h-[360px] sm:h-[460px] lg:h-[520px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative">
            {MAPS_API_KEY ? (
              <>
                <APIProvider apiKey={MAPS_API_KEY} language="id" region="ID">
                  <GoogleMap
                    mapId="DEMO_MAP_ID"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    defaultCenter={{ lat: driverLat, lng: driverLng }}
                    defaultZoom={12}
                    gestureHandling="greedy"
                    scrollwheel
                    draggable
                    disableDoubleClickZoom={false}
                    className="w-full h-full"
                  >
                    <MapRecenterController
                      targetLat={driverLat}
                      targetLng={driverLng}
                      focusKey={activeBooking?.id || 'default-manado'}
                      recenterSignal={recenterSignal}
                    />
                    {activeBooking && (
                      <BookingAddressGeocoder
                        pickupAddress={activeBooking.pickupLocation}
                        destAddress={activeBooking.dropoffLocation}
                        onResolved={(coords) =>
                          setResolvedMapCoords({
                            bookingId: activeBooking.id,
                            pickup: coords.pickup,
                            dest: coords.dest,
                          })
                        }
                      />
                    )}
                    <LiveRoutePolyline
                      originLat={pickupLat}
                      originLng={pickupLng}
                      destLat={destLat}
                      destLng={destLng}
                      onMeta={(km, min) => {
                        setRouteDistance(km);
                        setRouteDuration(min);
                      }}
                    />
                    {/* Pickup Pin */}
                    <AdvancedMarker
                      position={{ lat: pickupLat, lng: pickupLng }}
                      title="Alamat Antar"
                    >
                      <div className="px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-semibold shadow-md whitespace-nowrap">
                        Antar
                      </div>
                    </AdvancedMarker>
                    {/* Destination Pin */}
                    <AdvancedMarker
                      position={{ lat: destLat, lng: destLng }}
                      title="Titik Mitra"
                    >
                      <div className="px-2.5 py-1 rounded-md bg-white text-slate-900 border border-slate-300 text-[11px] font-semibold shadow-md whitespace-nowrap">
                        Tujuan
                      </div>
                    </AdvancedMarker>
                    {/* Live Courier Marker */}
                    <AdvancedMarker
                      position={{ lat: driverLat, lng: driverLng }}
                      title={`Kurir ${driverNameDisplay}`}
                    >
                      <div className="px-3 py-1.5 rounded-full bg-teal-700 text-white text-xs font-bold shadow-lg border-2 border-white whitespace-nowrap">
                        {driverNameDisplay.split(' ')[0]} · {speedDisplay}
                      </div>
                    </AdvancedMarker>
                  </GoogleMap>
                </APIProvider>
                <button
                  type="button"
                  onClick={() => setRecenterSignal((prev) => prev + 1)}
                  title="Pusatkan peta ke posisi kurir"
                  aria-label="Pusatkan peta ke posisi kurir"
                  className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white/95 border border-slate-200 rounded-lg shadow-sm hover:bg-white cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-teal-700" />
                  Pusatkan
                </button>
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-50">
                <Navigation className="w-10 h-10 text-teal-700 mb-3" />
                <p className="font-display font-semibold text-slate-900">
                  Peta Google Maps sedang memuat konfigurasi kunci API
                </p>
                <p className="text-sm text-slate-600 mt-1 max-w-md tabular-nums">
                  Koordinat kurir saat ini: {driverLat.toFixed(4)}, {driverLng.toFixed(4)}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Side Panel: Trip Selector + Live Driver Details */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {bookings.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <label className="block text-xs font-semibold text-slate-700">
                Pilih Pesanan Aktif
              </label>
              <select
                value={activeBooking?.id || ''}
                onChange={(e) => onSelectBookingId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono"
              >
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingCode} — {b.vehicleName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-5 flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <p className="text-xs font-medium text-teal-700">
                  {currentStatusText}
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {driverNameDisplay}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{vehicleLabel}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 tabular-nums">
                <div>
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Estimasi tiba
                  </p>
                  <p className="font-display text-xl font-bold text-slate-900 mt-0.5">
                    {etaDisplay}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <RouteIcon className="w-3.5 h-3.5" />
                    Kecepatan / Jarak
                  </p>
                  <p className="font-display text-xl font-bold text-slate-900 mt-0.5">
                    {routeDistance ? `${routeDistance} km` : speedDisplay}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 text-sm border-t border-slate-100 pt-3">
                {activeBooking && (
                  <div>
                    <p className="text-xs text-slate-500">Pemesan</p>
                    <p className="font-medium text-slate-800">
                      {activeBooking.customerName}{' '}
                      <span className="font-mono text-xs text-slate-500">
                        ({activeBooking.customerPhone})
                      </span>
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-slate-500">Alamat antar</p>
                  <p className="font-medium text-slate-800">
                    {activeBooking?.pickupLocation || preset.pickup.label}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Catatan / tujuan</p>
                  <p className="font-medium text-slate-800">
                    {activeBooking?.dropoffLocation || preset.dest.label}
                  </p>
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums pt-1">
                  GPS: {driverLat.toFixed(5)}, {driverLng.toFixed(5)}
                  {liveLoc?.updatedAt ? ` · ${formatDateTime(liveLoc.updatedAt)}` : ''}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={buildWhatsappUrl(
                    driverPhoneDisplay,
                    `Halo ${driverNameDisplay}, saya ingin menanyakan posisi pengantaran barang untuk pesanan ${activeBooking?.bookingCode || 'SewaKlikAja'}.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp Kurir
                </a>
                <a
                  href={`tel:${driverPhoneDisplay}`}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  Telepon
                </a>
              </div>

              <button
                type="button"
                disabled={advancing}
                onClick={handleAdvanceStep}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Play className="w-4 h-4 text-teal-700" />
                {isAdmin && liveLoc
                  ? advancing
                    ? 'Memperbarui GPS...'
                    : 'Perbarui Posisi Kurir (Live)'
                  : 'Simulasi Pergerakan Berikutnya'}
              </button>

              {!userSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full min-h-[40px] text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  Masuk dengan Google untuk melacak pesanan pribadi Anda
                </button>
              )}

              {userSignedIn && !activeBooking && (
                <button
                  type="button"
                  onClick={onGoToFleet}
                  className="w-full min-h-[40px] text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  Kembali ke beranda untuk membuat pesanan pertama
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
