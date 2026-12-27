import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import {
  CAR_CATEGORIES,
  isMotorcycleCategory,
  MOTORCYCLE_CATEGORIES,
  Vehicle,
  VEHICLE_CATEGORIES,
  VEHICLE_STATUS_LABELS,
  VehicleCategory,
} from '../types';
import { HERO_IMAGE_URL } from '../data/fleetData';
import { calcRentalDays, formatIDR } from '../utils/format';
import { VehicleImage } from './VehicleImage';

const VehiclePhotoCarousel: React.FC<{
  vehicle: Vehicle;
}> = ({ vehicle }) => {
  const photos = useMemo(() => {
    const raw = [vehicle.imageUrl, ...(vehicle.imageUrls || [])].filter(Boolean);
    return Array.from(new Set(raw));
  }, [vehicle.imageUrl, vehicle.imageUrls]);

  const [index, setIndex] = useState(0);
  const safeIndex = index < photos.length ? index : 0;

  if (photos.length <= 1) {
    return (
      <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100">
        <VehicleImage
          src={photos[0] || vehicle.imageUrl}
          alt={`${vehicle.brand} ${vehicle.name}`}
          className="w-full h-full object-cover"
          fallbackLabel={vehicle.name}
        />
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-100 group">
      <VehicleImage
        src={photos[safeIndex]}
        alt={`${vehicle.brand} ${vehicle.name} — foto ${safeIndex + 1}`}
        className="w-full h-full object-cover"
        fallbackLabel={vehicle.name}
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
  loading: boolean;
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  withDriverDefault: boolean;
  onWithDriverChange: (val: boolean) => void;
  onBookVehicle: (vehicle: Vehicle) => void;
  isAdmin: boolean;
  onGoToTracking: () => void;
}

export const FleetView: React.FC<FleetViewProps> = ({
  vehicles,
  loading,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  withDriverDefault,
  onWithDriverChange,
  onBookVehicle,
  isAdmin,
  onGoToTracking,
}) => {
  const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'ALL' | 'car' | 'motorcycle'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<VehicleCategory | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const rentalDays = calcRentalDays(startDate, endDate);

  const carCount = useMemo(
    () => vehicles.filter((v) => !isMotorcycleCategory(v.category)).length,
    [vehicles]
  );
  const motoCount = useMemo(
    () => vehicles.filter((v) => isMotorcycleCategory(v.category)).length,
    [vehicles]
  );

  const availableCategories = useMemo(() => {
    if (vehicleTypeFilter === 'car') return CAR_CATEGORIES;
    if (vehicleTypeFilter === 'motorcycle') return MOTORCYCLE_CATEGORIES;
    return VEHICLE_CATEGORIES;
  }, [vehicleTypeFilter]);

  const handleVehicleTypeChange = (nextType: 'ALL' | 'car' | 'motorcycle') => {
    setVehicleTypeFilter(nextType);
    setCategoryFilter('ALL');
  };

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vehicles
      .filter((v) => {
        const isMoto = isMotorcycleCategory(v.category);
        if (vehicleTypeFilter === 'car' && isMoto) return false;
        if (vehicleTypeFilter === 'motorcycle' && !isMoto) return false;
        if (categoryFilter !== 'ALL' && v.category !== categoryFilter) return false;
        if (onlyAvailable && v.status !== 'available') return false;
        if (q) {
          const typeLabel = isMoto ? 'motor sepeda motor' : 'mobil';
          const hay = `${typeLabel} ${v.name} ${v.brand} ${v.category} ${v.fuel} ${v.plateNumber}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.dailyRate - b.dailyRate;
        if (sortBy === 'price_desc') return b.dailyRate - a.dailyRate;
        return b.totalTrips - a.totalTrips;
      });
  }, [vehicles, vehicleTypeFilter, categoryFilter, onlyAvailable, searchQuery, sortBy]);

  const scrollToCatalog = () => {
    document.getElementById('katalog-armada')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-8 sm:space-y-12 pb-12">
      {/* Hero Section: Balanced 2-Column Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
            <p className="text-xs sm:text-sm font-semibold text-teal-700 tracking-wide">
              OtoKlikAja · Manado &amp; Sekitarnya
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-900 leading-[1.12] tracking-tight text-balance">
              Sewa mobil &amp; motor instan, siap jalan dalam hitungan menit.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
              Pilih armada mobil atau motor terawat sesuai kebutuhan perjalanan Anda. Bayar instan via QRIS atau Virtual Account dan terima konfirmasi WhatsApp otomatis dari tim OtoKlikAja.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors min-h-[44px] cursor-pointer"
              >
                Cari Armada
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  handleVehicleTypeChange('motorcycle');
                  scrollToCatalog();
                }}
                className="inline-flex items-center justify-center px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors min-h-[44px] cursor-pointer"
              >
                Lihat Armada Motor
              </button>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 max-w-md">
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  {vehicles.length}
                </p>
                <p className="text-xs text-slate-500">Unit siap jalan</p>
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  &lt; 2 mnt
                </p>
                <p className="text-xs text-slate-500">Konfirmasi WA</p>
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                  24 jam
                </p>
                <p className="text-xs text-slate-500">Dukungan penuh</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative h-56 sm:h-72 lg:h-full lg:min-h-[380px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <VehicleImage
                src={HERO_IMAGE_URL}
                alt="Armada SUV modern OtoKlikAja"
                className="w-full h-full object-cover object-center"
                fallbackLabel="OtoKlikAja"
              />
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent flex items-end p-4 sm:p-5">
                <div className="text-white">
                  <p className="text-xs text-slate-200">
                    Unit unggulan · Asuransi dasar termasuk
                  </p>
                  <p className="font-display text-sm sm:text-base font-semibold">
                    Touring White SUV AWD — siap antar ke bandara &amp; pusat kota
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Horizontal Booking Search Strip */}
        <div className="mt-6 sm:mt-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-end">

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1.5">
                Tanggal ambil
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
                Tanggal kembali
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
                Layanan pengemudi (mobil)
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
                  Dengan Supir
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
                  Lepas Kunci
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={scrollToCatalog}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              Lihat Tarif ({rentalDays} hr)
            </button>
          </div>
        </div>
      </section>

      {/* Fleet Search & Catalog Grid */}
      <section
        id="katalog-armada"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Pencarian Armada
            </h2>
            <p className="text-sm text-slate-600 mt-1 tabular-nums">
              Menampilkan {filteredVehicles.length} dari {vehicles.length} unit · estimasi untuk {rentalDays} hari sewa
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari model, merek, tipe..."
                className="w-full sm:w-56 min-h-[40px] pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-slate-500 shrink-0 hidden sm:block" />
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'popular' | 'price_asc' | 'price_desc')
                }
                aria-label="Urutkan armada"
                className="flex-1 sm:flex-none min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                <option value="popular">Paling Populer</option>
                <option value="price_asc">Harga Terendah</option>
                <option value="price_desc">Harga Tertinggi</option>
              </select>
            </div>
          </div>
        </div>

        {/* Vehicle Type Segmented Switch + Available Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-full sm:w-auto"
            role="tablist"
            aria-label="Jenis kendaraan"
          >
            {(
              [
                { id: 'ALL', label: `Semua (${vehicles.length})` },
                { id: 'car', label: `Mobil (${carCount})` },
                { id: 'motorcycle', label: `Motor (${motoCount})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={vehicleTypeFilter === item.id}
                onClick={() => handleVehicleTypeChange(item.id)}
                className={`min-h-[38px] px-3.5 text-xs sm:text-sm font-semibold rounded-md whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  vehicleTypeFilter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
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

        {/* Category Filter Tabs */}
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
            Semua Tipe
          </button>
          {availableCategories.map((cat) => (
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
        </div>

        {/* Fleet Grid */}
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
        ) : filteredVehicles.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="font-display text-base font-semibold text-slate-900 mb-1">
              Tidak ada armada yang cocok
            </p>
            <p className="text-sm text-slate-600 mb-4">
              Coba ubah kategori kendaraan atau kata kunci pencarian Anda.
            </p>
            <button
              type="button"
              onClick={() => {
                setVehicleTypeFilter('ALL');
                setCategoryFilter('ALL');
                setSearchQuery('');
                setOnlyAvailable(false);
              }}
              className="px-4 py-2 text-sm font-medium text-teal-700 border border-teal-700 rounded-lg hover:bg-teal-50 transition-colors cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVehicles.map((vehicle) => {
              const statusMeta = VEHICLE_STATUS_LABELS[vehicle.status];
              const isMoto = isMotorcycleCategory(vehicle.category);
              const effectiveWithDriver = isMoto ? false : withDriverDefault;
              const estTotal =
                (vehicle.dailyRate +
                  (effectiveWithDriver ? vehicle.driverFeePerDay : 0)) *
                rentalDays;
              const isAvailable = vehicle.status === 'available';

              return (
                <article
                  key={vehicle.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-sm"
                >
                  <VehiclePhotoCarousel vehicle={vehicle} />

                  <div className="p-4 sm:p-5 flex flex-col flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                      <span className="truncate">
                        {isMoto ? 'Motor' : 'Mobil'} · {vehicle.category} · {vehicle.year}
                      </span>
                      <span className={`font-semibold shrink-0 ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                      {vehicle.name}
                    </h3>

                    <p className="text-xs text-slate-600 mt-1.5 flex items-center gap-3 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {vehicle.seats} {isMoto ? 'orang' : 'kursi'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicle.transmission}</span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicle.fuel}</span>
                    </p>

                    <p className="text-xs text-slate-500 mt-2.5 line-clamp-2 flex-1">
                      {vehicle.description}
                    </p>

                    <div className="mt-4 pt-4 border-t border-slate-100 flex items-end justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {isMoto
                            ? `Lepas kunci · 2 helm · ${rentalDays} hari`
                            : `${effectiveWithDriver ? 'Dengan supir' : 'Lepas kunci'} · ${rentalDays} hari`}
                        </p>
                        <p className="font-display text-lg font-bold text-slate-900 tabular-nums leading-tight">
                          {formatIDR(vehicle.dailyRate)}
                          <span className="text-xs font-normal text-slate-500"> /hari</span>
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Est. total {formatIDR(estTotal)}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => onBookVehicle(vehicle)}
                        className={`min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isAvailable
                            ? 'bg-teal-700 text-white hover:bg-teal-800'
                            : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {isAvailable ? 'Pesan' : 'Tidak Tersedia'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Operational Summary Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 pt-8 text-sm">
          <div>
            <h3 className="font-display font-semibold text-slate-900 mb-1">
              01. Pembayaran Instan Aman
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Transaksi otomatis terverifikasi melalui QRIS, Virtual Account bank nasional, E-Wallet, serta kartu kredit dan debit.
            </p>
          </div>
          <div>
            <h3 className="font-display font-semibold text-slate-900 mb-1">
              02. Konfirmasi WhatsApp Langsung
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Rincian pemesanan, bukti lunas, dan informasi pengemudi disiapkan otomatis untuk dikirim ke WhatsApp Anda.
            </p>
          </div>
          <div>
            <h3 className="font-display font-semibold text-slate-900 mb-1">
              03. Armada Terawat &amp; Siap Jalan
            </h3>
            <p className="text-slate-600 leading-relaxed">
              Setiap kendaraan dicek rutin sebelum penjemputan, lengkap dengan perlindungan asuransi dasar dan layanan pelanggan 24 jam.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
