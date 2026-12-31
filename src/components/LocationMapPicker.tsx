import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Crosshair,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
} from 'lucide-react';
import { MANADO_AREA_PRESETS, MANADO_DEFAULT_ROUTE } from '../data/fleetData';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface LocationMapPickerProps {
  lat: number;
  lng: number;
  locationLabel: string;
  onChangeCoords: (lat: number, lng: number) => void;
  onChangeLabel: (label: string) => void;
}

const PickerCameraPan: React.FC<{
  lat: number;
  lng: number;
  panSignal: number;
  targetZoom: number | null;
}> = ({ lat, lng, panSignal, targetZoom }) => {
  const map = useMap();
  const lastSignalRef = useRef(panSignal);

  useEffect(() => {
    if (!map || lastSignalRef.current === panSignal) return;
    lastSignalRef.current = panSignal;
    map.panTo({ lat, lng });
    if (targetZoom !== null) {
      map.setZoom(targetZoom);
    }
  }, [map, lat, lng, panSignal, targetZoom]);

  return null;
};

export const LocationMapPicker: React.FC<LocationMapPickerProps> = ({
  lat,
  lng,
  locationLabel,
  onChangeCoords,
  onChangeLabel,
}) => {
  const [panSignal, setPanSignal] = useState(0);
  const [targetZoom, setTargetZoom] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const safeLat = Number.isFinite(lat) ? lat : MANADO_DEFAULT_ROUTE.pickup.lat;
  const safeLng = Number.isFinite(lng) ? lng : MANADO_DEFAULT_ROUTE.pickup.lng;

  const panToCoords = (zoom: number | null = null) => {
    setTargetZoom(zoom);
    setPanSignal((prev) => prev + 1);
  };

  const handleMapClick = (event: MapMouseEvent) => {
    const clicked = event.detail.latLng;
    if (!clicked) return;
    const nextLat = Number(clicked.lat.toFixed(6));
    const nextLng = Number(clicked.lng.toFixed(6));
    onChangeCoords(nextLat, nextLng);
    setGeoStatus({
      type: 'success',
      text: `Titik dipilih manual (${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}).`,
    });
  };

  const handleMarkerDragEnd = (event: {
    latLng?: { lat: () => number; lng: () => number } | null;
  }) => {
    const dragged = event.latLng;
    if (!dragged) return;
    const nextLat = Number(dragged.lat().toFixed(6));
    const nextLng = Number(dragged.lng().toFixed(6));
    onChangeCoords(nextLat, nextLng);
    setGeoStatus({
      type: 'success',
      text: `Pin digeser ke (${nextLat.toFixed(5)}, ${nextLng.toFixed(5)}).`,
    });
  };

  const handleSelectPreset = (preset: { label: string; lat: number; lng: number }) => {
    onChangeCoords(preset.lat, preset.lng);
    onChangeLabel(preset.label);
    setGeoStatus(null);
    panToCoords(14);
  };

  const handleUseCurrentLocation = () => {
    setGeoStatus(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus({
        type: 'error',
        text: 'Perangkat atau browser ini tidak mendukung GPS lokasi otomatis. Silakan tunjuk titik langsung di peta.',
      });
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLng = Number(position.coords.longitude.toFixed(6));
        const accuracy = Math.round(position.coords.accuracy || 0);
        onChangeCoords(nextLat, nextLng);
        if (
          !locationLabel.trim() ||
          locationLabel === MANADO_DEFAULT_ROUTE.pickup.label
        ) {
          onChangeLabel('Lokasi saat ini (GPS)');
        }
        setLocating(false);
        setGeoStatus({
          type: 'success',
          text:
            accuracy > 0
              ? `Lokasi saat ini ditemukan (akurasi ±${accuracy} m). Anda tetap bisa mengetuk peta untuk menyempurnakan titik.`
              : 'Lokasi saat ini ditemukan. Anda tetap bisa mengetuk peta untuk menyempurnakan titik.',
        });
        panToCoords(16);
      },
      (error) => {
        setLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGeoStatus({
            type: 'error',
            text: 'Izin lokasi ditolak. Aktifkan izin lokasi di browser/pengaturan HP lalu coba lagi, atau ketuk titik langsung di peta.',
          });
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGeoStatus({
            type: 'error',
            text: 'Sinyal lokasi/GPS tidak tersedia. Pastikan GPS HP aktif, lalu coba lagi.',
          });
        } else if (error.code === error.TIMEOUT) {
          setGeoStatus({
            type: 'error',
            text: 'Waktu pencarian lokasi habis. Coba lagi di area terbuka atau pilih titik langsung di peta.',
          });
        } else {
          setGeoStatus({
            type: 'error',
            text: 'Gagal mengambil lokasi saat ini. Silakan pilih titik langsung di peta.',
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  const mapsPreviewUrl = `https://www.google.com/maps?q=${safeLat},${safeLng}`;
  const mapsEmbedUrl = `https://maps.google.com/maps?q=${safeLat},${safeLng}&z=16&output=embed`;

  return (
    <div className="sm:col-span-2 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-teal-700" />
          Titik Lokasi Toko / Unit (Maps)
        </span>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          {safeLat.toFixed(5)}, {safeLng.toFixed(5)}
        </span>
      </div>

      {/* Primary Mobile-Friendly GPS Button + Open in Google Maps */}
      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
        >
          {locating ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <LocateFixed className="w-4 h-4 shrink-0" />
          )}
          <span>
            {locating ? 'Mencari Lokasi GPS...' : 'Bagikan / Gunakan Lokasi Saat Ini'}
          </span>
        </button>

        <a
          href={mapsPreviewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <span>Cek di Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>

      {geoStatus && (
        <p
          className={`text-xs rounded-lg px-3 py-2 border leading-relaxed ${
            geoStatus.type === 'success'
              ? 'bg-teal-50 text-teal-900 border-teal-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {geoStatus.text}
        </p>
      )}

      <input
        type="text"
        value={locationLabel}
        onChange={(e) => onChangeLabel(e.target.value)}
        placeholder="Patokan / alamat singkat (mis. Jl. Piere Tendean, Megamas)"
        maxLength={200}
        className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
      />

      {/* Quick jump Manado areas */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {MANADO_AREA_PRESETS.map((preset) => {
          const isSelected =
            Math.abs(safeLat - preset.lat) < 0.001 && Math.abs(safeLng - preset.lng) < 0.001;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              className={`shrink-0 px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Map */}
      <div className="h-[260px] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100 relative">
        {MAPS_API_KEY ? (
          <>
            <APIProvider apiKey={MAPS_API_KEY} language="id" region="ID">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={{ lat: safeLat, lng: safeLng }}
                defaultZoom={14}
                gestureHandling="greedy"
                scrollwheel
                draggable
                disableDoubleClickZoom={false}
                onClick={handleMapClick}
                className="w-full h-full"
              >
                <PickerCameraPan
                  lat={safeLat}
                  lng={safeLng}
                  panSignal={panSignal}
                  targetZoom={targetZoom}
                />
                <AdvancedMarker
                  position={{ lat: safeLat, lng: safeLng }}
                  draggable
                  onDragEnd={handleMarkerDragEnd}
                  title="Geser atau ketuk peta untuk mengatur lokasi"
                >
                  <div className="flex flex-col items-center">
                    <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold shadow-md whitespace-nowrap">
                      Lokasi Anda
                    </span>
                    <span className="w-3 h-3 -mt-1 rotate-45 bg-teal-700 border-r border-b border-white shadow-sm" />
                  </div>
                </AdvancedMarker>
              </GoogleMap>
            </APIProvider>
            <button
              type="button"
              onClick={() => panToCoords(16)}
              title="Pusatkan ke pin lokasi"
              className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 bg-white/95 border border-slate-200 rounded-md shadow-sm hover:bg-white cursor-pointer"
            >
              <Crosshair className="w-3 h-3 text-teal-700" />
              Pusatkan Pin
            </button>
          </>
        ) : (
          <iframe
            title="Pratinjau Lokasi di Google Maps"
            src={mapsEmbedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-full h-full border-0"
          />
        )}
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        {MAPS_API_KEY
          ? 'Tekan "Bagikan / Gunakan Lokasi Saat Ini" untuk mengambil posisi GPS HP otomatis, atau ketuk titik mana saja di peta / geser pin hijau untuk menyesuaikan.'
          : 'Tekan "Bagikan / Gunakan Lokasi Saat Ini" untuk mengambil posisi GPS HP otomatis, atau pilih area cepat di atas. Peta menampilkan pratinjau titik Anda saat ini.'}
      </p>

      {!MAPS_API_KEY && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="block text-[10px] font-medium text-slate-500 mb-0.5">
              Latitude
            </span>
            <input
              type="number"
              step="0.00001"
              value={safeLat}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isFinite(val) && val >= -90 && val <= 90) {
                  onChangeCoords(val, safeLng);
                }
              }}
              aria-label="Latitude"
              className="w-full min-h-[36px] px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="block text-[10px] font-medium text-slate-500 mb-0.5">
              Longitude
            </span>
            <input
              type="number"
              step="0.00001"
              value={safeLng}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isFinite(val) && val >= -180 && val <= 180) {
                  onChangeCoords(safeLat, val);
                }
              }}
              aria-label="Longitude"
              className="w-full min-h-[36px] px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-lg"
            />
          </label>
        </div>
      )}
    </div>
  );
};
