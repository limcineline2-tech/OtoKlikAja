import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  MessageCircle,
  MapPin,
  X,
} from 'lucide-react';
import {
  Booking,
  isMotorcycleCategory,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  Vehicle,
  WhatsappLog,
} from '../types';
import { CITY_ROUTE_PRESETS } from '../data/fleetData';
import { calcRentalDays, formatIDR, formatShortDate } from '../utils/format';
import { buildWhatsappUrl } from '../utils/whatsapp';
import { createBookingWithTrackingAndWA } from '../services/firestoreService';
import { VehicleImage } from './VehicleImage';

interface BookingModalProps {
  vehicle: Vehicle;
  initialStartDate: string;
  initialEndDate: string;
  initialWithDriver: boolean;
  defaultName: string;
  userSignedIn: boolean;
  isAdmin: boolean;
  onRequireSignIn: () => Promise<boolean>;
  onClose: () => void;
  onSuccessTrack: (booking: Booking) => void;
  onViewOrders: () => void;
}

const CAR_INSURANCE_PER_DAY = 75000;
const MOTO_INSURANCE_PER_DAY = 25000;

const QrisMatrix: React.FC = () => (
  <svg
    viewBox="0 0 120 120"
    className="w-28 h-28 bg-white border border-slate-200 rounded-lg p-2 shrink-0"
    aria-label="Kode QRIS pembayaran instan"
  >
    {/* Top-left finder */}
    <rect x="6" y="6" width="30" height="30" fill="#0f172a" />
    <rect x="11" y="11" width="20" height="20" fill="#fff" />
    <rect x="16" y="16" width="10" height="10" fill="#0f172a" />
    {/* Top-right finder */}
    <rect x="84" y="6" width="30" height="30" fill="#0f172a" />
    <rect x="89" y="11" width="20" height="20" fill="#fff" />
    <rect x="94" y="16" width="10" height="10" fill="#0f172a" />
    {/* Bottom-left finder */}
    <rect x="6" y="84" width="30" height="30" fill="#0f172a" />
    <rect x="11" y="89" width="20" height="20" fill="#fff" />
    <rect x="16" y="94" width="10" height="10" fill="#0f172a" />
    {/* Data modules */}
    <rect x="44" y="8" width="6" height="6" fill="#0f172a" />
    <rect x="56" y="8" width="6" height="6" fill="#0f172a" />
    <rect x="68" y="14" width="6" height="6" fill="#0f172a" />
    <rect x="44" y="20" width="12" height="6" fill="#0f172a" />
    <rect x="62" y="26" width="6" height="12" fill="#0f172a" />
    <rect x="8" y="44" width="6" height="12" fill="#0f172a" />
    <rect x="20" y="50" width="12" height="6" fill="#0f172a" />
    <rect x="38" y="44" width="18" height="6" fill="#0f766e" />
    <rect x="44" y="56" width="6" height="18" fill="#0f172a" />
    <rect x="56" y="50" width="12" height="12" fill="#0f766e" />
    <rect x="74" y="44" width="6" height="18" fill="#0f172a" />
    <rect x="86" y="50" width="12" height="6" fill="#0f172a" />
    <rect x="104" y="44" width="10" height="12" fill="#0f172a" />
    <rect x="8" y="68" width="18" height="6" fill="#0f172a" />
    <rect x="56" y="74" width="12" height="6" fill="#0f172a" />
    <rect x="74" y="68" width="18" height="6" fill="#0f172a" />
    <rect x="98" y="74" width="16" height="6" fill="#0f172a" />
    <rect x="44" y="86" width="12" height="6" fill="#0f172a" />
    <rect x="62" y="92" width="12" height="12" fill="#0f172a" />
    <rect x="80" y="86" width="12" height="6" fill="#0f172a" />
    <rect x="98" y="92" width="14" height="14" fill="#0f172a" />
    <rect x="44" y="102" width="12" height="12" fill="#0f172a" />
    <rect x="80" y="104" width="12" height="10" fill="#0f172a" />
  </svg>
);

export const BookingModal: React.FC<BookingModalProps> = ({
  vehicle,
  initialStartDate,
  initialEndDate,
  initialWithDriver,
  defaultName,
  userSignedIn,
  isAdmin,
  onRequireSignIn,
  onClose,
  onSuccessTrack,
  onViewOrders,
}) => {
  const preset = CITY_ROUTE_PRESETS[vehicle.city];

  const [customerName, setCustomerName] = useState(defaultName);
  const [customerPhone, setCustomerPhone] = useState('081234567890');
  const [pickupLocation, setPickupLocation] = useState(preset.pickup.label);
  const [dropoffLocation, setDropoffLocation] = useState(preset.dest.label);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [withDriver, setWithDriver] = useState(initialWithDriver);
  const [includeInsurance, setIncludeInsurance] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const [confirmedResult, setConfirmedResult] = useState<{
    booking: Booking;
    whatsappLog: WhatsappLog;
  } | null>(null);

  const isMoto = isMotorcycleCategory(vehicle.category);
  const effectiveWithDriver = isMoto ? false : withDriver;
  const insurancePerDay = isMoto ? MOTO_INSURANCE_PER_DAY : CAR_INSURANCE_PER_DAY;
  const days = calcRentalDays(startDate, endDate);
  const basePrice = vehicle.dailyRate * days;
  const driverFee = effectiveWithDriver ? vehicle.driverFeePerDay * days : 0;
  const insuranceFee = includeInsurance ? insurancePerDay * days : 0;
  const totalAmount = basePrice + driverFee + insuranceFee;

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 9) {
      setErrorMsg('Mohon lengkapi nama dan nomor WhatsApp aktif Anda.');
      return;
    }

    if (!pickupLocation.trim() || !dropoffLocation.trim()) {
      setErrorMsg('Mohon isi lokasi penjemputan dan tujuan.');
      return;
    }

    setSubmitting(true);
    try {
      if (!userSignedIn) {
        const ok = await onRequireSignIn();
        if (!ok) {
          setSubmitting(false);
          return;
        }
      }

      const result = await createBookingWithTrackingAndWA({
        vehicle,
        customerName,
        customerPhone,
        pickupLocation,
        dropoffLocation,
        startDate,
        endDate,
        days,
        withDriver: effectiveWithDriver,
        paymentMethod,
        insuranceFee,
      });

      setConfirmedResult({
        booking: result.booking,
        whatsappLog: result.whatsappLog,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses pesanan.';
      setErrorMsg(msg.startsWith('{') ? 'Izin database ditolak. Pastikan email akun Google Anda terverifikasi.' : msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!confirmedResult) return;
    try {
      await navigator.clipboard.writeText(confirmedResult.whatsappLog.messageBody);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pemesanan dan Pembayaran Instan"
    >
      <div className="bg-white w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[88vh] rounded-t-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              {confirmedResult ? 'Pembayaran Berhasil' : 'Pemesanan & Pembayaran Instan'}
            </h2>
            <p className="text-xs text-slate-500">
              {confirmedResult
                ? `Kode pesanan ${confirmedResult.booking.bookingCode} · Konfirmasi WhatsApp siap dikirim`
                : `${vehicle.name} · ${vehicle.city} · ${vehicle.plateNumber}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto flex-1 p-5">
          {confirmedResult ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 bg-teal-50 border border-teal-200 rounded-xl">
                <CheckCircle2 className="w-6 h-6 text-teal-700 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-teal-900">
                    Pembayaran {formatIDR(confirmedResult.booking.totalAmount)} terverifikasi lunas
                  </p>
                  <p className="text-teal-800 mt-0.5 tabular-nums">
                    Referensi: {confirmedResult.booking.paymentRef} ·{' '}
                    {PAYMENT_METHOD_LABELS[confirmedResult.booking.paymentMethod].label}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 pb-5">
                <div>
                  <p className="text-xs text-slate-500">Armada &amp; Periode</p>
                  <p className="font-semibold text-slate-900">
                    {confirmedResult.booking.vehicleName}
                  </p>
                  <p className="text-slate-600 tabular-nums">
                    {formatShortDate(confirmedResult.booking.startDate)} –{' '}
                    {formatShortDate(confirmedResult.booking.endDate)} ({confirmedResult.booking.days} hari)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Pengemudi &amp; Jemput</p>
                  <p className="font-semibold text-slate-900">
                    {confirmedResult.booking.withDriver
                      ? `${confirmedResult.booking.driverName} (${confirmedResult.booking.driverPhone})`
                      : isMoto
                      ? 'Lepas Kunci (termasuk 2 helm SNI)'
                      : 'Lepas Kunci'}
                  </p>
                  <p className="text-slate-600 truncate">
                    {confirmedResult.booking.pickupLocation}
                  </p>
                </div>
              </div>

              {/* WhatsApp Confirmation Preview */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Notifikasi Konfirmasi WhatsApp
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? 'Tersalin' : 'Salin pesan'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  {confirmedResult.whatsappLog.messageBody}
                </pre>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <a
                    href={buildWhatsappUrl(
                      confirmedResult.booking.customerPhone,
                      confirmedResult.whatsappLog.messageBody
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Kirim via WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={onViewOrders}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Lihat Pesanan Saya
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form id="booking-form" onSubmit={handlePaySubmit} className="space-y-6">
              {/* Vehicle Mini Summary */}
              <div className="flex items-center gap-4 pb-4 border-b border-slate-200">
                <div className="w-24 h-18 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                  <VehicleImage
                    src={vehicle.imageUrl}
                    alt={vehicle.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={vehicle.name}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500">
                    {isMoto ? 'Motor' : 'Mobil'} · {vehicle.brand} · {vehicle.category} · {vehicle.transmission}
                  </p>
                  <p className="font-display text-base font-bold text-slate-900 truncate">
                    {vehicle.name}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                    {isMoto
                      ? `${formatIDR(vehicle.dailyRate)}/hari · Lepas kunci · 2 helm SNI`
                      : `${formatIDR(vehicle.dailyRate)}/hari · Supir +${formatIDR(vehicle.driverFeePerDay)}/hari`}
                  </p>
                </div>
              </div>

              {/* Customer & Trip Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Nama lengkap
                  </span>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Adi Pratama"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Nomor WhatsApp (konfirmasi dikirim ke sini)
                  </span>
                  <input
                    required
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal ambil
                  </span>
                  <input
                    required
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm tabular-nums border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal kembali
                  </span>
                  <input
                    required
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm tabular-nums border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Lokasi penjemputan
                  </span>
                  <input
                    required
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Tujuan perjalanan
                  </span>
                  <input
                    required
                    type="text"
                    value={dropoffLocation}
                    onChange={(e) => setDropoffLocation(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              {/* Service Options */}
              <div className="flex flex-wrap items-center gap-5 py-2 border-y border-slate-100 text-sm">
                {isMoto ? (
                  <p className="text-slate-700 font-medium">
                    Lepas kunci · termasuk 2 helm SNI dan jas hujan
                  </p>
                ) : (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={withDriver}
                      onChange={(e) => setWithDriver(e.target.checked)}
                      className="w-4 h-4 accent-teal-700"
                    />
                    <span className="text-slate-800">
                      Termasuk pengemudi (+{formatIDR(vehicle.driverFeePerDay)}/hari)
                    </span>
                  </label>
                )}

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInsurance}
                    onChange={(e) => setIncludeInsurance(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span className="text-slate-800">
                    Asuransi perjalanan (+{formatIDR(insurancePerDay)}/hari)
                  </span>
                </label>
              </div>

              {/* Instant Payment Method Selector */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-teal-700" />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Pilih Metode Pembayaran Instan
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => {
                    const info = PAYMENT_METHOD_LABELS[method];
                    const selected = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'border-teal-700 bg-teal-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          {info.label}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{info.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'QRIS' && (
                  <div className="flex items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <QrisMatrix />
                    <div className="text-xs sm:text-sm text-slate-600 space-y-1">
                      <p className="font-semibold text-slate-900">
                        Scan QRIS Otomatis (Mode Simulasi Instan)
                      </p>
                      <p>
                        Klik tombol Bayar Instan di bawah untuk memverifikasi pembayaran dan langsung menerbitkan konfirmasi WhatsApp.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Price Breakdown */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>
                    Sewa armada ({days} hari × {formatIDR(vehicle.dailyRate)})
                  </span>
                  <span>{formatIDR(basePrice)}</span>
                </div>
                {effectiveWithDriver && (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Biaya pengemudi ({days} hari × {formatIDR(vehicle.driverFeePerDay)})
                    </span>
                    <span>{formatIDR(driverFee)}</span>
                  </div>
                )}
                {includeInsurance && (
                  <div className="flex justify-between text-slate-600">
                    <span>Asuransi perjalanan ({days} hari)</span>
                    <span>{formatIDR(insuranceFee)}</span>
                  </div>
                )}
                <div className="flex justify-between font-display font-bold text-base text-slate-900 pt-2 border-t border-slate-200">
                  <span>Total Pembayaran</span>
                  <span>{formatIDR(totalAmount)}</span>
                </div>
              </div>

              {errorMsg && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {errorMsg}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Sticky Footer CTA */}
        {!confirmedResult && (
          <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="tabular-nums">
              <p className="text-xs text-slate-500">
                {userSignedIn ? 'Siap diproses instan' : 'Anda akan diminta masuk dengan Google'}
              </p>
              <p className="font-display text-lg font-bold text-slate-900">
                {formatIDR(totalAmount)}
              </p>
            </div>
            <button
              type="submit"
              form="booking-form"
              disabled={submitting}
              className="min-h-[46px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Memproses Pembayaran...' : 'Bayar Instan & Konfirmasi'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
