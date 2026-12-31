import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  MapPin,
  Star,
  X,
} from 'lucide-react';
import { BookedSlot, Review, Vehicle } from '../types';
import { checkDateRangeAvailability } from '../utils/availability';
import { calcRentalDays, formatDateTime, formatIDR, formatShortDate } from '../utils/format';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import { VehicleImage } from './VehicleImage';

interface ItemDetailModalProps {
  vehicle: Vehicle;
  bookedSlots: BookedSlot[];
  reviews: Review[];
  isFavorited: boolean;
  startDate: string;
  endDate: string;
  withDriverDefault: boolean;
  onChangeDates: (start: string, end: string) => void;
  onToggleFavorite: (vehicleId: string) => void;
  onProceedToBook: (vehicle: Vehicle, quantity: number) => void;
  onClose: () => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  vehicle,
  bookedSlots,
  reviews,
  isFavorited,
  startDate,
  endDate,
  withDriverDefault,
  onChangeDates,
  onToggleFavorite,
  onProceedToBook,
  onClose,
}) => {
  const photos = useMemo(() => {
    const raw = [vehicle.imageUrl, ...(vehicle.imageUrls || [])].filter(Boolean);
    return Array.from(new Set(raw));
  }, [vehicle.imageUrl, vehicle.imageUrls]);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const safeIdx = photoIdx < photos.length ? photoIdx : 0;
  const totalStock = Math.max(0, vehicle.stock ?? 1);
  const days = calcRentalDays(startDate, endDate);

  const availability = useMemo(
    () =>
      checkDateRangeAvailability(
        vehicle.id,
        totalStock,
        startDate,
        endDate,
        quantity,
        bookedSlots
      ),
    [vehicle.id, totalStock, startDate, endDate, quantity, bookedSlots]
  );

  const itemReviews = useMemo(
    () => reviews.filter((r) => r.vehicleId === vehicle.id),
    [reviews, vehicle.id]
  );

  const avgRating = useMemo(() => {
    if (itemReviews.length === 0) return vehicle.rating;
    const sum = itemReviews.reduce((acc, r) => acc + r.rating, 0);
    return Number((sum / itemReviews.length).toFixed(1));
  }, [itemReviews, vehicle.rating]);

  const estBase = vehicle.dailyRate * days * quantity;
  const estTotal = estBase + (withDriverDefault ? vehicle.driverFeePerDay : 0);
  const canBook = vehicle.status === 'available' && totalStock > 0 && availability.available;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${vehicle.name}`}
    >
      <div className="bg-white w-full sm:max-w-4xl max-h-[82vh] sm:max-h-[90vh] rounded-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
          <div className="min-w-0 pr-3">
            <p className="text-xs text-slate-500 truncate">
              {vehicle.category} · {vehicle.ownerName || 'Mitra SewaKlikAja'}
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900 truncate">
              {vehicle.name}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(vehicle.id)}
              aria-label={isFavorited ? 'Hapus dari favorit' : 'Simpan ke favorit'}
              className={`w-10 h-10 flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                isFavorited
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Heart className={`w-5 h-5 ${isFavorited ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail"
              className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-5 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Gallery + Specs */}
            <div className="lg:col-span-6 space-y-4">
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                <VehicleImage
                  src={photos[safeIdx] || vehicle.imageUrl}
                  alt={vehicle.name}
                  className="w-full h-full object-cover"
                  fallbackLabel={vehicle.name}
                />
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Foto sebelumnya"
                      onClick={() => setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/60 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Foto berikutnya"
                      onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/60 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {photos.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {photos.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setPhotoIdx(idx)}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer ${
                        idx === safeIdx ? 'border-teal-700' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <VehicleImage
                        src={url}
                        alt={`Foto ${idx + 1}`}
                        className="w-full h-full object-cover"
                        fallbackLabel={`${idx + 1}`}
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    {avgRating.toFixed(1)}
                  </span>
                  <span>·</span>
                  <span>{itemReviews.length} ulasan terverifikasi</span>
                  <span>·</span>
                  <span>Kondisi {vehicle.condition || 'Sangat Baik'}</span>
                  <span>·</span>
                  <span>Stok {totalStock}</span>
                </div>

                <p className="text-slate-700 leading-relaxed">{vehicle.description}</p>

                <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <span>
                      {vehicle.locationLabel || 'Manado & Sekitarnya'}
                      {typeof vehicle.locationLat === 'number' &&
                        typeof vehicle.locationLng === 'number' && (
                          <a
                            href={`https://www.google.com/maps?q=${vehicle.locationLat},${vehicle.locationLng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 ml-2 font-semibold text-teal-700 hover:underline"
                          >
                            Buka Maps
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                    </span>
                  </p>
                  <p className="tabular-nums">
                    SKU: <span className="font-mono text-slate-800">{vehicle.plateNumber}</span> · Biaya antar:{' '}
                    <span className="font-medium text-slate-800">
                      {vehicle.driverFeePerDay > 0 ? formatIDR(vehicle.driverFeePerDay) : 'Gratis'}
                    </span>
                    {vehicle.deposit && vehicle.deposit > 0
                      ? ` · Deposit ${formatIDR(vehicle.deposit)}`
                      : ''}
                  </p>
                </div>
              </div>
            </div>

            {/* Availability Calendar & Quantity */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Cek Ketersediaan Jadwal
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatShortDate(startDate)} – {formatShortDate(endDate)} ({days} hari)
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 shrink-0">
                  <span>Jumlah</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, totalStock)}
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(
                        Math.max(1, Math.min(Math.max(1, totalStock), Number(e.target.value) || 1))
                      )
                    }
                    className="w-16 min-h-[36px] px-2 text-center font-semibold tabular-nums border border-slate-300 rounded-lg"
                  />
                </label>
              </div>

              <AvailabilityCalendar
                vehicleId={vehicle.id}
                totalStock={totalStock}
                slots={bookedSlots}
                startDate={startDate}
                endDate={endDate}
                quantity={quantity}
                onSelectRange={onChangeDates}
              />

              {!availability.available ? (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  Stok tidak mencukupi pada tanggal:{' '}
                  <span className="font-semibold tabular-nums">
                    {availability.conflictDates.slice(0, 4).join(', ')}
                    {availability.conflictDates.length > 4 ? '…' : ''}
                  </span>
                  . Pilih tanggal lain atau kurangi jumlah unit.
                </p>
              ) : (
                <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2 tabular-nums">
                  Tersedia untuk {quantity} unit pada jadwal yang dipilih (sisa min. {availability.minRemaining} unit/hari).
                </p>
              )}
            </div>
          </div>

          {/* Verified Reviews Section */}
          <div className="pt-5 border-t border-slate-200 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              Ulasan Penyewa ({itemReviews.length})
            </h3>
            {itemReviews.length === 0 ? (
              <p className="text-sm text-slate-500">
                Belum ada ulasan dari penyewa untuk barang ini. Jadilah yang pertama memberi ulasan setelah masa sewa selesai.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/40 px-4">
                {itemReviews.map((rev) => (
                  <div key={rev.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{rev.customerName}</span>
                      <span className="text-slate-500 tabular-nums">
                        {formatDateTime(rev.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= rev.rating
                              ? 'text-amber-500 fill-amber-500'
                              : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="tabular-nums">
            <p className="text-xs text-slate-500">
              {quantity} unit × {days} hari
              {withDriverDefault && vehicle.driverFeePerDay > 0
                ? ` + antar ${formatIDR(vehicle.driverFeePerDay)}`
                : ''}
            </p>
            <p className="font-display text-xl font-bold text-slate-900">
              {formatIDR(estTotal)}
            </p>
          </div>
          <button
            type="button"
            disabled={!canBook}
            onClick={() => onProceedToBook(vehicle, quantity)}
            className="min-h-[46px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
          >
            {canBook ? 'Sewa Sekarang' : 'Jadwal Penuh / Tidak Tersedia'}
          </button>
        </div>
      </div>
    </div>
  );
};
