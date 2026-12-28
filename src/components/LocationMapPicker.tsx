import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin } from 'lucide-react';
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
}> = ({ lat, lng, panSignal }) => {
  const map = useMap();
  const lastSignalRef = useRef(panSignal);

  useEffect(() => {
    if (!map || lastSignalRef.current === panSignal) return;
    lastSignalRef.current = panSignal;
    map.panTo({ lat, lng });
  }, [map, lat, lng, panSignal]);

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

  const handleMapClick = (event: MapMouseEvent) => {
    const clicked = event.detail.latLng;
    if (!clicked) return;
    const nextLat = Number(clicked.lat.toFixed(6));
    const nextLng = Number(clicked.lng.toFixed(6));
    onChangeCoords(nextLat, nextLng);
  };

  const handleMarkerDragEnd = (event: { latLng?: { lat: () => number; lng: () => number } | null }) => {
    const dragged = event.latLng;
    if (!dragged) return;
    const nextLat = Number(dragged.lat().toFixed(6));
    const nextLng = Number(dragged.lng().toFixed(6));
    onChangeCoords(nextLat, nextLng);
  };

  const handleSelectPreset = (preset: { label: string; lat: number; lng: number }) => {
    onChangeCoords(preset.lat, preset.lng);
    onChangeLabel(preset.label);
    setPanSignal((prev) => prev + 1);
  };

  const handleRecenter = () => {
    setPanSignal((prev) => prev + 1);
  };

  return (
    <div className="sm:col-span-2 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-teal-700" />
          Titik Lokasi Unit (Maps)
        </span>
        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
          {lat.toFixed(5)}, {lng.toFixed(5)}
        </span>
      </div>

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
            Math.abs(lat - preset.lat) < 0.001 && Math.abs(lng - preset.lng) < 0.001;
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
      <div className="h-[240px] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100 relative">
        {MAPS_API_KEY ? (
          <>
            <APIProvider apiKey={MAPS_API_KEY} language="id" region="ID">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={{
                  lat: Number.isFinite(lat) ? lat : MANADO_DEFAULT_ROUTE.pickup.lat,
                  lng: Number.isFinite(lng) ? lng : MANADO_DEFAULT_ROUTE.pickup.lng,
                }}
                defaultZoom={13}
                gestureHandling="greedy"
                scrollwheel
                draggable
                disableDoubleClickZoom={false}
                onClick={handleMapClick}
                className="w-full h-full"
              >
                <PickerCameraPan lat={lat} lng={lng} panSignal={panSignal} />
                <AdvancedMarker
                  position={{ lat, lng }}
                  draggable
                  onDragEnd={handleMarkerDragEnd}
                  title="Geser atau klik peta untuk mengatur lokasi unit"
                >
                  <div className="flex flex-col items-center">
                    <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold shadow-md whitespace-nowrap">
                      Lokasi Unit
                    </span>
                    <span className="w-3 h-3 -mt-1 rotate-45 bg-teal-700 border-r border-b border-white shadow-sm" />
                  </div>
                </AdvancedMarker>
              </GoogleMap>
            </APIProvider>
            <button
              type="button"
              onClick={handleRecenter}
              title="Pusatkan ke pin lokasi unit"
              className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 bg-white/95 border border-slate-200 rounded-md shadow-sm hover:bg-white cursor-pointer"
            >
              <Crosshair className="w-3 h-3 text-teal-700" />
              Pusatkan Pin
            </button>
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-50 gap-2">
            <MapPin className="w-6 h-6 text-teal-700" />
            <p className="text-xs text-slate-600">
              Peta Google Maps tidak tersedia. Anda tetap dapat memilih area cepat di atas atau mengisi koordinat secara manual.
            </p>
            <div className="grid grid-cols-2 gap-2 w-full max-w-xs">
              <input
                type="number"
                step="0.00001"
                value={lat}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= -90 && val <= 90) {
                    onChangeCoords(val, lng);
                  }
                }}
                aria-label="Latitude"
                className="min-h-[34px] px-2 text-xs font-mono bg-white border border-slate-200 rounded"
              />
              <input
                type="number"
                step="0.00001"
                value={lng}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val) && val >= -180 && val <= 180) {
                    onChangeCoords(lat, val);
                  }
                }}
                aria-label="Longitude"
                className="min-h-[34px] px-2 text-xs font-mono bg-white border border-slate-200 rounded"
              />
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500">
        Klik titik mana saja di peta atau geser pin hijau untuk menentukan posisi parkir/pengambilan unit secara akurat.
      </p>
    </div>
  );
};
