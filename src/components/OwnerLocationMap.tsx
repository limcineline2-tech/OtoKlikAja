import React, { useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
} from '@vis.gl/react-google-maps';
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Navigation,
} from 'lucide-react';
import { getItemCoords, hasValidCoords } from '../utils/distance';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export interface ResolvedOwnerLocation {
  ownerName: string;
  label: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string;
  directionsUrl: string;
}

export function resolveOwnerLocation(params: {
  ownerName?: string;
  vehicleLabel?: string;
  vehicleLat?: number;
  vehicleLng?: number;
  partnerStoreName?: string;
  partnerLabel?: string;
  partnerLat?: number;
  partnerLng?: number;
}): ResolvedOwnerLocation {
  const ownerName =
    params.ownerName?.trim() ||
    params.partnerStoreName?.trim() ||
    'Pemilik Alat / Mitra SewaKlikAja';
  const label =
    params.vehicleLabel?.trim() ||
    params.partnerLabel?.trim() ||
    'Manado & Sekitarnya';

  const vehicleCoords = hasValidCoords(params.vehicleLat, params.vehicleLng)
    ? { lat: params.vehicleLat as number, lng: params.vehicleLng as number }
    : null;
  const partnerCoords = hasValidCoords(params.partnerLat, params.partnerLng)
    ? { lat: params.partnerLat as number, lng: params.partnerLng as number }
    : null;
  const landmarkCoords = getItemCoords({
    locationLabel: label,
  });

  const coords = vehicleCoords || partnerCoords || landmarkCoords;

  if (coords) {
    const lat = Number(coords.lat.toFixed(6));
    const lng = Number(coords.lng.toFixed(6));
    return {
      ownerName,
      label,
      lat,
      lng,
      mapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    };
  }

  const encodedQuery = encodeURIComponent(`${label}, Manado, Sulawesi Utara`);
  return {
    ownerName,
    label,
    lat: null,
    lng: null,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodedQuery}`,
  };
}

interface OwnerLocationMapProps {
  location: ResolvedOwnerLocation;
  compact?: boolean;
  onUseAddress?: () => void;
}

export const OwnerLocationMap: React.FC<OwnerLocationMapProps> = ({
  location,
  compact = false,
  onUseAddress,
}) => {
  const [copied, setCopied] = useState(false);

  const hasCoords = location.lat !== null && location.lng !== null;
  const mapsEmbedUrl = hasCoords
    ? `https://maps.google.com/maps?q=${location.lat},${location.lng}&z=16&output=embed`
    : '';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.mapsUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold text-teal-800 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>Lokasi Pemilik Alat / Titik Ambil</span>
          </p>
          <p className="text-sm font-semibold text-slate-900 break-words">
            {location.ownerName}
          </p>
          <p className="text-xs text-slate-600 leading-relaxed break-words">
            {location.label}
          </p>
        </div>
        {hasCoords && location.lat !== null && location.lng !== null && (
          <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
          </span>
        )}
      </div>

      {hasCoords && location.lat !== null && location.lng !== null && !compact && (
        <div className="h-[200px] sm:h-[220px] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100 relative">
          {MAPS_API_KEY ? (
            <APIProvider apiKey={MAPS_API_KEY} language="id" region="ID">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={{ lat: location.lat, lng: location.lng }}
                defaultZoom={15}
                gestureHandling="cooperative"
                scrollwheel={false}
                draggable
                disableDoubleClickZoom={false}
                className="w-full h-full"
              >
                <AdvancedMarker
                  position={{ lat: location.lat, lng: location.lng }}
                  title={`Lokasi ${location.ownerName}`}
                >
                  <div className="flex flex-col items-center">
                    <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold shadow-md whitespace-nowrap max-w-[160px] truncate">
                      {location.ownerName}
                    </span>
                    <span className="w-3 h-3 -mt-1 rotate-45 bg-teal-700 border-r border-b border-white shadow-sm" />
                  </div>
                </AdvancedMarker>
              </GoogleMap>
            </APIProvider>
          ) : (
            <iframe
              title={`Lokasi ${location.ownerName} di Google Maps`}
              src={mapsEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full border-0"
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={location.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>Buka Google Maps</span>
        </a>
        <a
          href={location.directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-700 rounded-lg hover:bg-teal-50 transition-colors"
        >
          <Navigation className="w-3.5 h-3.5 shrink-0" />
          <span>Petunjuk Arah</span>
        </a>
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          ) : (
            <Copy className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{copied ? 'Link Tersalin' : 'Salin Link Maps'}</span>
        </button>
        {onUseAddress && (
          <button
            type="button"
            onClick={onUseAddress}
            className="min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-200/80 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Pakai sebagai lokasi ambil
          </button>
        )}
      </div>
    </div>
  );
};
