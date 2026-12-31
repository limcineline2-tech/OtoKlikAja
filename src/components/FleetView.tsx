import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  BookedSlot,
  CAR_CATEGORIES,
  ITEM_CATEGORIES,
  MOTORCYCLE_CATEGORIES,
  Review,
  Vehicle,
  VEHICLE_STATUS_LABELS,
  VehicleCategory,
} from '../types';
import { HERO_IMAGE_URL, MANADO_AREA_PRESETS } from '../data/fleetData';
import { checkDateRangeAvailability } from '../utils/availability';
import { calcDistanceKm, formatDistance, getItemCoords } from '../utils/distance';
import { calcRentalDays, formatIDR } from '../utils/format';
import { VehicleImage } from './VehicleImage';

const ItemPhotoCarousel: React.FC<{
  item: Vehicle;
}> = ({ item }) => {
  const photos = useMemo(() => {
    const raw = [item.imageUrl, ...(item.imageUrls || [])].filter(Boolean);
    return Array.from(new Set(raw));
  }, [item.imageUrl, item.imageUrls]);

  const [index, setIndex] = useState(0);
  const safeIndex = index < photos.length ? index : 0;

  if (photos.length <= 1) {
    return (
      <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
        <VehicleImage
          src={photos[0] || item.imageUrl}
          alt={`${item.brand} ${item.name}`}
          className="w-full h-full object-cover"
          fallbackLabel={item.name}
        />
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100 group">
      <VehicleImage
        src={photos[safeIndex]}
        alt={`${item.brand} ${item.name} — foto ${safeIndex + 1}`}
        className="w-full h-full object-cover"
        fallbackLabel={item.name}
      />

      <button
        type="button"
        aria-label="Foto sebelumnya"
        onClick={(e) => {
          e.stopPropagation();
          setIndex((prev) => (prev - 1 + photos.length) % photos.length);
        }}
        className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/55 text-white flex items-center justify-center hover:bg-slate-950/75 transition-colors cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <button
        type="button"
        aria-label="Foto berikutnya"
        onClick={(e) => {
          e.stopPropagation();
          setIndex((prev) => (prev + 1) % photos.length);
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/55 text-white flex items-center justify-center hover:bg-slate-950/75 transition-colors cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5 pointer-events-none">
        {photos.map((photoUrl, dotIdx) => (
          <button
            key={`${photoUrl}-${dotIdx}`}
            type="button"
            aria-label={`Lihat foto ${dotIdx + 1}`}
            onClick={(e) => {
              e.stopPropagation();
              setIndex(dotIdx);
            }}
            className={`pointer-events-auto h-1.5 rounded-full transition-all cursor-pointer ${
              dotIdx === safeIndex
                ? 'w-4 bg-white shadow-xs'
                : 'w-1.5 bg-white/60 hover:bg-white/85'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

interface FleetViewProps {
  vehicles: Vehicle[];
  bookedSlots: BookedSlot[];
  reviews: Review[];
  favoriteIds: Set<string>;
  loading: boolean;
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  withDriverDefault: boolean;
  onWithDriverChange: (val: boolean) => void;
  onBookVehicle: (vehicle: Vehicle) => void;
  onViewDetail: (vehicle: Vehicle) => void;
  onToggleFavorite: (vehicleId: string) => void;
  onOpenPartnerSignup: () => void;
  isAdmin: boolean;
  onGoToTracking: () => void;
}

export const FleetView: React.FC<FleetViewProps> = ({
  vehicles,
  bookedSlots,
  reviews,
  favoriteIds,
  loading,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  withDriverDefault,
  onWithDriverChange,
  onBookVehicle,
  onViewDetail,
  onToggleFavorite,
  onOpenPartnerSignup,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<VehicleCategory | 'ALL' | 'KENDARAAN'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'nearest' | 'price_asc' | 'price_desc'>('popular');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    label: string;
    source: 'gps' | 'preset';
    accuracy?: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [radiusKm, setRadiusKm] = useState<number | null>(null);

  const rentalDays = calcRentalDays(startDate, endDate);

  const handleUseCurrentLocation = () => {
    setLocationError('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError(
        'Browser Anda tidak mendukung GPS. Silakan pilih area Manado secara manual.'
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setUserLocation({
          lat: latitude,
          lng: longitude,
          label: 'Lokasi Anda (GPS)',
          source: 'gps',
          accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
        });
        setSortBy('nearest');
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            'Izin lokasi ditolak. Aktifkan izin lokasi di browser atau pilih area Manado secara manual.'
          );
        } else if (err.code === err.TIMEOUT) {
          setLocationError(
            'Gagal mendapatkan lokasi tepat waktu. Coba lagi atau pilih area Manado.'
          );
        } else {
          setLocationError(
            'Lokasi tidak tersedia saat ini. Silakan pilih area Manado secara manual.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleSelectAreaPreset = (label: string) => {
    setLocationError('');
    if (!label) {
      handleClearLocation();
      return;
    }
    const preset = MANADO_AREA_PRESETS.find((p) => p.label === label);
    if (!preset) return;
    setUserLocation({
      lat: preset.lat,
      lng: preset.lng,
      label: preset.label,
      source: 'preset',
    });
    setSortBy('nearest');
  };

  const handleClearLocation = () => {
    setUserLocation(null);
    setRadiusKm(null);
    setLocationError('');
    setSortBy((prev) => (prev === 'nearest' ? 'popular' : prev));
  };

  const distanceMap = useMemo(() => {
    const map = new Map<string, number | null>();
    if (!userLocation) return map;
    for (const item of vehicles) {
      const coords = getItemCoords(item);
      if (!coords) {
        map.set(item.id, null);
      } else {
        map.set(
          item.id,
          calcDistanceKm(userLocation.lat, userLocation.lng, coords.lat, coords.lng)
        );
      }
    }
    return map;
  }, [vehicles, userLocation]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vehicles
      .filter((item) => {
        if (categoryFilter === 'KENDARAAN') {
          if (
            !CAR_CATEGORIES.includes(item.category) &&
            !MOTORCYCLE_CATEGORIES.includes(item.category)
          ) {
            return false;
          }
        } else if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
          return false;
        }
        if (onlyAvailable && item.status !== 'available') return false;
        if (userLocation && radiusKm !== null) {
          const dist = distanceMap.get(item.id);
          if (dist === null || dist === undefined || dist > radiusKm) return false;
        }
        if (q) {
          const hay = `${item.name} ${item.brand} ${item.category} ${item.plateNumber} ${item.ownerName || ''} ${item.locationLabel || ''} ${item.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'nearest' && userLocation) {
          const da = distanceMap.get(a.id);
          const db = distanceMap.get(b.id);
          const aValid = da !== null && da !== undefined;
          const bValid = db !== null && db !== undefined;
          if (aValid && bValid && da !== db) return da - db;
          if (aValid !== bValid) return aValid ? -1 : 1;
          return b.totalTrips - a.totalTrips;
        }
        if (sortBy === 'price_asc') return a.dailyRate - b.dailyRate;
        if (sortBy === 'price_desc') return b.dailyRate - a.dailyRate;
        return b.totalTrips - a.totalTrips;
      });
  }, [
    vehicles,
    categoryFilter,
    onlyAvailable,
    searchQuery,
    sortBy,
    userLocation,
    radiusKm,
    distanceMap,
  ]);

  const scrollToCatalog = () => {
    document.getElementById('katalog-sewa')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-8 sm:space-y-12 pb-12">
      {/* Hero Section: Balanced 2-Column Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
            <p className="text-xs sm:text-sm font-semibold text-teal-700 tracking-wide">
              Marketplace Sewa Alat &amp; Barang · Manado &amp; Sekitarnya
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-900 leading-[1.12] tracking-tight text-balance">
              Sewa alat &amp; barang berkualitas, siap antar atau ambil langsung.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
              Temukan kamera, tenda camping, sound system, perkakas kerja, hingga proyektor terawat di sekitar Manado. Bayar instan via QRIS atau Virtual Account dengan konfirmasi WhatsApp langsung.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors min-h-[44px] cursor-pointer"
              >
                Jelajahi Katalog
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('Kamera & Studio');
                  scrollToCatalog();
                }}
                className="inline-flex items-center justify-center px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors min-h-[44px] cursor-pointer"
              >
                Lihat Kategori Populer
              </button>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 max-w-md">
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  {vehicles.length}
                </p>
                <p className="text-xs text-slate-500">Alat &amp; barang</p>
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  &lt; 2 mnt
                </p>
                <p className="text-xs text-slate-500">Konfirmasi WA</p>
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  QRIS / VA
                </p>
                <p className="text-xs text-slate-500">Bayar instan</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-56 sm:h-72 lg:h-full lg:min-h-[380px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <VehicleImage
                src={HERO_IMAGE_URL}
                alt="Koleksi alat dan barang sewa SewaKlikAja Manado"
                className="w-full h-full object-cover object-center"
                fallbackLabel="SewaKlikAja"
              />
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent flex items-end p-4 sm:p-5">
                <div className="text-white">
                  <p className="text-xs text-slate-200">
                    Siap sewa harian · Dicek sebelum serah terima
                  </p>
                  <p className="font-display text-sm sm:text-base font-semibold">
                    Kamera, outdoor, audio acara, perkakas &amp; elektronik di Manado
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Horizontal Rental Schedule Strip */}
        <div className="mt-6 sm:mt-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-end">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1.5">
                Tanggal mulai
              </span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg tabular-nums focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1.5">
                Tanggal selesai
              </span>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg tabular-nums focus:bg-white"
              />
            </label>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-1.5">
                Serah terima
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg min-h-[44px]">
                <button
                  type="button"
                  onClick={() => onWithDriverChange(true)}
                  className={`text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap px-2 ${
                    withDriverDefault
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Antar
                </button>
                <button
                  type="button"
                  onClick={() => onWithDriverChange(false)}
                  className={`text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap px-2 ${
                    !withDriverDefault
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ambil Sendiri
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={scrollToCatalog}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              Lihat Harga ({rentalDays} hr)
            </button>
          </div>
        </div>
      </section>

      {/* Catalog Search & Grid */}
      <section
        id="katalog-sewa"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Katalog Sewa Alat &amp; Barang
            </h2>
            <p className="text-sm text-slate-600 mt-1 tabular-nums">
              Menampilkan {filteredItems.length} dari {vehicles.length} item · estimasi untuk {rentalDays} hari sewa
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kamera, tenda, bor, speaker..."
                className="w-full sm:w-64 min-h-[40px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-slate-500 shrink-0 hidden sm:block" />
              <select
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value as
                    | 'popular'
                    | 'nearest'
                    | 'price_asc'
                    | 'price_desc';
                  setSortBy(next);
                  if (next === 'nearest' && !userLocation) {
                    handleUseCurrentLocation();
                  }
                }}
                aria-label="Urutkan katalog"
                className="flex-1 sm:flex-none min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value="popular">Paling Populer</option>
                <option value="nearest">Terdekat</option>
                <option value="price_asc">Harga Terendah</option>
                <option value="price_desc">Harga Tertinggi</option>
              </select>
            </div>
          </div>
        </div>

        {/* Location-Based Search Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locating}
              className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors shrink-0 cursor-pointer ${
                userLocation?.source === 'gps'
                  ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                  : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
              } disabled:opacity-70 disabled:cursor-wait`}
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LocateFixed className="w-4 h-4" />
              )}
              {locating ? 'Mendeteksi lokasi...' : 'Gunakan Lokasi Saya'}
            </button>

            <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5 min-w-0">
              <div className="relative flex-1 min-w-0">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={userLocation?.source === 'preset' ? userLocation.label : ''}
                  onChange={(e) => handleSelectAreaPreset(e.target.value)}
                  aria-label="Pilih area pencarian di Manado"
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:bg-white"
                >
                  <option value="">Atau pilih area di Manado...</option>
                  {MANADO_AREA_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.label}>
                      Dekat {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              {userLocation && (
                <select
                  value={radiusKm === null ? 'ALL' : String(radiusKm)}
                  onChange={(e) =>
                    setRadiusKm(e.target.value === 'ALL' ? null : Number(e.target.value))
                  }
                  aria-label="Filter jarak radius"
                  className="sm:w-40 min-h-[40px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg text-slate-800 shrink-0"
                >
                  <option value="ALL">Semua jarak</option>
                  <option value="2">Dalam 2 km</option>
                  <option value="5">Dalam 5 km</option>
                  <option value="10">Dalam 10 km</option>
                  <option value="25">Dalam 25 km</option>
                </select>
              )}
            </div>
          </div>

          {userLocation && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <Navigation className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span className="truncate">
                  Diurutkan di sekitar{' '}
                  <strong className="font-semibold text-slate-900">
                    {userLocation.label}
                  </strong>
                  {userLocation.source === 'gps' && userLocation.accuracy
                    ? ` (akurasi ±${userLocation.accuracy} m)`
                    : ''}
                  {radiusKm !== null ? ` · radius ≤ ${radiusKm} km` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClearLocation}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-medium cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                Hapus lokasi
              </button>
            </div>
          )}

          {locationError && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {locationError}
            </p>
          )}
        </div>

        {/* Category Filter Tabs + Available Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`min-h-[38px] px-3.5 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Semua
            </button>
            {ITEM_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3.5 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCategoryFilter('KENDARAAN')}
              className={`min-h-[38px] px-3.5 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                categoryFilter === 'KENDARAAN'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Kendaraan
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="w-4 h-4 accent-teal-700 rounded"
            />
            Hanya yang tersedia
          </label>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-slate-100 rounded w-1/3" />
                  <div className="h-5 bg-slate-100 rounded w-2/3" />
                  <div className="h-10 bg-slate-100 rounded w-full mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="font-display text-base font-semibold text-slate-900 mb-1">
              {userLocation && radiusKm !== null
                ? `Belum ada barang dalam radius ${radiusKm} km`
                : 'Tidak ada alat atau barang yang cocok'}
            </p>
            <p className="text-sm text-slate-600 mb-4">
              {userLocation && radiusKm !== null
                ? `Coba perluas radius pencarian di sekitar ${userLocation.label} atau reset filter.`
                : 'Coba pilih kategori lain atau ubah kata kunci pencarian Anda.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {userLocation && radiusKm !== null && (
                <button
                  type="button"
                  onClick={() => setRadiusKm(null)}
                  className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
                >
                  Tampilkan Semua Jarak
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setSearchQuery('');
                  setOnlyAvailable(false);
                  setRadiusKm(null);
                }}
                className="px-4 py-2 text-sm font-medium text-teal-700 border border-teal-700 rounded-lg hover:bg-teal-50 transition-colors cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => {
              const statusMeta = VEHICLE_STATUS_LABELS[item.status];
              const totalStock = Math.max(0, item.stock ?? 1);
              const dateAvail = checkDateRangeAvailability(
                item.id,
                totalStock,
                startDate,
                endDate,
                1,
                bookedSlots
              );
              const estTotal =
                item.dailyRate * rentalDays +
                (withDriverDefault ? item.driverFeePerDay : 0);
              const isAvailable = item.status === 'available' && totalStock > 0 && dateAvail.available;
              const isFav = favoriteIds.has(item.id);
              const itemReviewCount =
                reviews.filter((r) => r.vehicleId === item.id).length || item.reviewCount || 0;
              const distanceKm = userLocation ? distanceMap.get(item.id) ?? null : null;

              return (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onViewDetail(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onViewDetail(item);
                      }
                    }}
                    className="relative cursor-pointer"
                  >
                    <ItemPhotoCarousel item={item} />
                    <button
                      type="button"
                      aria-label={isFav ? `Hapus ${item.name} dari favorit` : `Simpan ${item.name} ke favorit`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
                        isFav
                          ? 'bg-rose-600 text-white'
                          : 'bg-white/90 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                      <span className="truncate tabular-nums">
                        {item.category} · {item.condition || 'Sangat Baik'} · Stok {totalStock}
                      </span>
                      <span
                        className={`font-semibold shrink-0 ${
                          item.status !== 'available'
                            ? statusMeta.className
                            : dateAvail.available
                              ? 'text-teal-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {item.status !== 'available'
                          ? statusMeta.label
                          : dateAvail.available
                            ? 'Tersedia'
                            : 'Penuh tgl ini'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewDetail(item)}
                      className="text-left cursor-pointer group"
                    >
                      <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 leading-snug group-hover:text-teal-700 transition-colors">
                        {item.name}
                      </h3>
                    </button>

                    <div className="flex items-center gap-2 text-xs text-slate-600 mt-1.5 min-w-0">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 shrink-0 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {item.rating.toFixed(1)}
                      </span>
                      {itemReviewCount > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500 shrink-0 tabular-nums">
                            {itemReviewCount} ulasan
                          </span>
                        </>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">
                          {item.ownerName || 'Mitra SewaKlikAja'}
                        </span>
                      </span>
                    </div>

                    {(distanceKm !== null || item.locationLabel) && (
                      <div className="flex items-center gap-1.5 text-xs mt-1.5 min-w-0">
                        {distanceKm !== null ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-teal-700 shrink-0 tabular-nums">
                            <Navigation className="w-3 h-3 shrink-0" />
                            {userLocation?.source === 'gps'
                              ? `${formatDistance(distanceKm)} dari Anda`
                              : formatDistance(distanceKm)}
                          </span>
                        ) : (
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        {item.locationLabel && (
                          <>
                            {distanceKm !== null && <span className="text-slate-300">·</span>}
                            <span className="text-slate-500 truncate">
                              {item.locationLabel}
                            </span>
                          </>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-slate-500 mt-2.5 line-clamp-2 flex-1">
                      {item.description}
                    </p>

                    <div className="mt-4 pt-4 border-t border-slate-100 flex items-end justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {withDriverDefault ? 'Antar ke lokasi' : 'Ambil sendiri'} · {rentalDays} hari
                        </p>
                        <p className="font-display text-lg font-bold text-slate-900 tabular-nums leading-tight">
                          {formatIDR(item.dailyRate)}
                          <span className="text-xs font-normal text-slate-500"> /hari</span>
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums truncate">
                          Est. {formatIDR(estTotal)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onViewDetail(item)}
                          className="min-h-[42px] px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => onBookVehicle(item)}
                          className={`min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                            isAvailable
                              ? 'bg-teal-700 text-white hover:bg-teal-800'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {isAvailable ? 'Sewa' : 'Penuh'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean 3-Step Operational Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 pt-8 text-sm">
          <div>
            <h3 className="font-display font-semibold text-slate-900 mb-1">
              01. Pilih Alat &amp; Jadwal
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Telusuri kebutuhan fotografi, camping, acara, hingga perkakas proyek lengkap dengan lokasi titik pengambilan di Manado.
            </p>
          </div>
          <div>
            <h3 className="font-display font-semibold text-slate-900 mb-1">
              02. Pembayaran Instan &amp; Transparan
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Selesaikan sewa lewat QRIS, Virtual Account, atau E-Wallet dengan rincian harga harian, biaya antar, dan deposit yang jelas.
            </p>
          </div>
          <div>
            <h3 className="font-display font-semibold text-slate-900 mb-1">
              03. Antar ke Lokasi atau Ambil Sendiri
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Konfirmasi pesanan otomatis tersambung ke WhatsApp Admin sehingga serah terima alat lebih cepat dan terpantau.
            </p>
          </div>
        </div>
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <p className="text-slate-600">
            Punya kamera, tenda, perkakas, atau alat acara yang jarang dipakai di Manado?
          </p>
          <button
            type="button"
            onClick={onOpenPartnerSignup}
            className="text-teal-700 font-semibold hover:underline whitespace-nowrap shrink-0 text-left sm:text-right cursor-pointer"
          >
            Daftar Jadi Mitra Gratis →
          </button>
        </div>
      </section>
    </div>
  );
};
