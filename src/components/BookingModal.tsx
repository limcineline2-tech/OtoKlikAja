import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  MessageCircle,
  QrCode,
  X,
} from 'lucide-react';
import {
  Booking,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  Vehicle,
  WhatsappLog,
} from '../types';
import { calcRentalDays, formatIDR, formatShortDate } from '../utils/format';
import {
  ADMIN_WHATSAPP_DISPLAY,
  ADMIN_WHATSAPP_NUMBER,
  buildWhatsappUrl,
} from '../utils/whatsapp';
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

const PROTECTION_PER_DAY = 15000;

function generateVaNumber(method: PaymentMethod): string {
  if (method === 'VA_BCA') return `8808 ${ADMIN_WHATSAPP_NUMBER}`;
  if (method === 'VA_MANDIRI') return `8950 ${ADMIN_WHATSAPP_NUMBER}`;
  if (method === 'VA_BNI') return `8277 ${ADMIN_WHATSAPP_NUMBER}`;
  return ADMIN_WHATSAPP_NUMBER;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const QrisPaymentCard: React.FC<{
  seed: string;
  amount: number;
  refCode: string;
}> = ({ seed, amount, refCode }) => {
  const modules = useMemo(() => {
    const size = 25;
    const cells: { x: number; y: number }[] = [];
    const base = hashSeed(seed);
    const inFinder = (r: number, c: number) =>
      (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
    const inAlign = (r: number, c: number) => r >= 16 && r <= 20 && c >= 16 && c <= 20;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (inFinder(r, c) || inAlign(r, c)) continue;
        if (r === 6 || c === 6) {
          if ((r + c) % 2 === 0) cells.push({ x: c, y: r });
          continue;
        }
        const v = hashSeed(`${base}-${r}-${c}`) % 10;
        if (v < 5) cells.push({ x: c, y: r });
      }
    }
    return cells;
  }, [seed]);

  return (
    <div className="bg-white border-2 border-slate-900 rounded-2xl p-4 sm:p-5 max-w-[300px] w-full mx-auto shadow-sm text-center space-y-3">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <span className="inline-flex items-center gap-1.5 font-display font-extrabold text-sm tracking-tight text-slate-900">
          <QrCode className="w-4 h-4 text-teal-700" />
          QRIS
        </span>
        <span className="text-[10px] font-semibold text-teal-800 tracking-wide">
          OTOKLIKAJA MANADO
        </span>
      </div>

      <div className="bg-white p-2 rounded-lg border border-slate-200 inline-block mx-auto">
        <svg
          viewBox="0 0 29 29"
          className="w-48 h-48 sm:w-52 sm:h-52 block"
          shapeRendering="crispEdges"
          aria-label="Kode QRIS pembayaran OtoKlikAja"
        >
          <rect x="0" y="0" width="29" height="29" fill="#ffffff" />
          <rect x="2" y="2" width="7" height="7" fill="#0f172a" />
          <rect x="3" y="3" width="5" height="5" fill="#ffffff" />
          <rect x="4" y="4" width="3" height="3" fill="#0f172a" />
          <rect x="20" y="2" width="7" height="7" fill="#0f172a" />
          <rect x="21" y="3" width="5" height="5" fill="#ffffff" />
          <rect x="22" y="4" width="3" height="3" fill="#0f172a" />
          <rect x="2" y="20" width="7" height="7" fill="#0f172a" />
          <rect x="3" y="21" width="5" height="5" fill="#ffffff" />
          <rect x="4" y="22" width="3" height="3" fill="#0f172a" />
          <rect x="18" y="18" width="5" height="5" fill="#0f766e" />
          <rect x="19" y="19" width="3" height="3" fill="#ffffff" />
          <rect x="20" y="20" width="1" height="1" fill="#0f766e" />
          {modules.map((m) => (
            <rect
              key={`${m.x}-${m.y}`}
              x={m.x + 2}
              y={m.y + 2}
              width="1"
              height="1"
              fill="#0f172a"
            />
          ))}
        </svg>
      </div>

      <div className="space-y-0.5 tabular-nums">
        <p className="text-[11px] text-slate-500 font-mono">
          Ref: {refCode} · NMID: ID1026008539731
        </p>
        <p className="font-display text-lg font-bold text-slate-900">
          {formatIDR(amount)}
        </p>
        <p className="text-[10px] text-slate-500">
          BCA · Mandiri · BNI · BRI · GoPay · OVO · DANA · ShopeePay
        </p>
      </div>
    </div>
  );
};

export const BookingModal: React.FC<BookingModalProps> = ({
  vehicle,
  initialStartDate,
  initialEndDate,
  initialWithDriver,
  defaultName,
  userSignedIn,
  onRequireSignIn,
  onClose,
  onViewOrders,
}) => {
  const [step, setStep] = useState<'form' | 'payment' | 'confirmed'>('form');
  const [customerName, setCustomerName] = useState(defaultName);
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);
  const [useDelivery, setUseDelivery] = useState(initialWithDriver);
  const [includeProtection, setIncludeProtection] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');

  const [paymentRef] = useState(
    () => `OKA-${String(Date.now()).slice(-6)}`
  );
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedAcc, setCopiedAcc] = useState(false);

  const [confirmedResult, setConfirmedResult] = useState<{
    booking: Booking;
    whatsappLog: WhatsappLog;
  } | null>(null);

  useEffect(() => {
    if (step !== 'payment') return;
    setSecondsLeft(15 * 60);
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [step]);

  const timerText = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  const days = calcRentalDays(startDate, endDate);
  const basePrice = vehicle.dailyRate * days;
  const deliveryFee = useDelivery ? vehicle.driverFeePerDay : 0;
  const protectionFee = includeProtection ? PROTECTION_PER_DAY * days : 0;
  const totalAmount = basePrice + deliveryFee + protectionFee;

  const prePaymentWaMessage = [
    `Halo Admin OtoKlikAja (${ADMIN_WHATSAPP_DISPLAY}), saya ingin konfirmasi pembayaran sewa:`,
    '',
    `Ref Pembayaran: *${paymentRef}*`,
    `Nama: ${customerName || '-'}`,
    `No. WA Pemesan: ${customerPhone || '-'}`,
    `Alat / Barang: ${vehicle.name} (${vehicle.plateNumber})`,
    `Periode: ${formatShortDate(startDate)} – ${formatShortDate(endDate)} (${days} hari)`,
    `Serah Terima: ${useDelivery ? 'Antar ke Lokasi' : 'Ambil Sendiri'}`,
    `Alamat: ${pickupLocation || '-'}`,
    `Catatan Lokasi: ${dropoffLocation || '-'}`,
    `Metode: ${PAYMENT_METHOD_LABELS[paymentMethod].label}`,
    `Total Bayar: *${formatIDR(totalAmount)}*`,
  ].join('\n');

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 9) {
      setErrorMsg('Mohon lengkapi nama dan nomor WhatsApp aktif Anda.');
      return;
    }

    if (!pickupLocation.trim()) {
      setErrorMsg(
        useDelivery
          ? 'Mohon isi alamat pengantaran alat/barang Anda.'
          : 'Mohon isi lokasi pengambilan atau patokan tempat Anda.'
      );
      return;
    }

    setStep('payment');
  };

  const handleConfirmPayment = async () => {
    setErrorMsg('');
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
        dropoffLocation: dropoffLocation.trim() || (vehicle.locationLabel || 'Manado'),
        startDate,
        endDate,
        days,
        withDriver: useDelivery,
        paymentMethod,
        insuranceFee: protectionFee,
      });

      setConfirmedResult({
        booking: result.booking,
        whatsappLog: result.whatsappLog,
      });
      setStep('confirmed');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses pesanan.';
      setErrorMsg(
        msg.startsWith('{')
          ? 'Izin database ditolak. Pastikan email akun Google Anda terverifikasi.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (text: string, mode: 'msg' | 'acc') => {
    try {
      await navigator.clipboard.writeText(text);
      if (mode === 'msg') {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        setCopiedAcc(true);
        setTimeout(() => setCopiedAcc(false), 2000);
      }
    } catch {
      if (mode === 'msg') setCopied(false);
      else setCopiedAcc(false);
    }
  };

  const modalTitle =
    step === 'confirmed'
      ? 'Pesanan & Pembayaran Berhasil'
      : step === 'payment'
        ? `Pembayaran ${PAYMENT_METHOD_LABELS[paymentMethod].label}`
        : 'Sewa Alat & Pembayaran';

  const modalSubtitle =
    step === 'confirmed' && confirmedResult
      ? `Kode pesanan ${confirmedResult.booking.bookingCode} · Konfirmasi WhatsApp siap dikirim`
      : step === 'payment'
        ? `Selesaikan pembayaran sebelum waktu habis · Ref ${paymentRef}`
        : `${vehicle.name} · ${vehicle.plateNumber}`;

  const vaOrAccountNumber = generateVaNumber(paymentMethod);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sewa Alat dan Pembayaran Instan"
    >
      <div className="bg-white w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[88vh] rounded-t-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              {modalTitle}
            </h2>
            <p className="text-xs text-slate-500">{modalSubtitle}</p>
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
          {step === 'confirmed' && confirmedResult ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 bg-teal-50 border border-teal-200 rounded-xl">
                <CheckCircle2 className="w-6 h-6 text-teal-700 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-teal-900">
                    Pembayaran {formatIDR(confirmedResult.booking.totalAmount)} terkonfirmasi
                  </p>
                  <p className="text-teal-800 mt-0.5 tabular-nums">
                    Referensi: {confirmedResult.booking.paymentRef} ·{' '}
                    {PAYMENT_METHOD_LABELS[confirmedResult.booking.paymentMethod].label}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 pb-5">
                <div>
                  <p className="text-xs text-slate-500">Alat / Barang &amp; Periode</p>
                  <p className="font-semibold text-slate-900">
                    {confirmedResult.booking.vehicleName}
                  </p>
                  <p className="text-slate-600 tabular-nums">
                    {formatShortDate(confirmedResult.booking.startDate)} –{' '}
                    {formatShortDate(confirmedResult.booking.endDate)} ({confirmedResult.booking.days} hari)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Serah Terima &amp; Lokasi</p>
                  <p className="font-semibold text-slate-900">
                    {confirmedResult.booking.withDriver
                      ? `Antar Kurir · ${confirmedResult.booking.driverName}`
                      : 'Ambil Sendiri di Titik Mitra'}
                  </p>
                  <p className="text-slate-600 text-xs sm:text-sm mt-0.5">
                    Alamat: {confirmedResult.booking.pickupLocation}
                  </p>
                  <p className="text-slate-600 text-xs sm:text-sm">
                    Catatan: {confirmedResult.booking.dropoffLocation}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Notifikasi Konfirmasi ke Admin ({ADMIN_WHATSAPP_DISPLAY})
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleCopyText(confirmedResult.whatsappLog.messageBody, 'msg')}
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
                      ADMIN_WHATSAPP_NUMBER,
                      confirmedResult.whatsappLog.messageBody
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Kirim ke WA Admin
                  </a>
                  <button
                    type="button"
                    onClick={onViewOrders}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Lihat Pesanan Saya
                  </button>
                </div>
                <p className="text-center text-xs text-slate-500">
                  Ingin menyimpan salinan ke nomor Anda sendiri?{' '}
                  <a
                    href={buildWhatsappUrl(
                      confirmedResult.booking.customerPhone,
                      confirmedResult.whatsappLog.messageBody
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-teal-700 hover:underline"
                  >
                    Kirim ke WA saya ({confirmedResult.booking.customerPhone})
                  </a>
                </p>
              </div>
            </div>
          ) : step === 'payment' ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-900 text-white rounded-xl tabular-nums">
                <div>
                  <p className="text-xs text-slate-300">Total Pembayaran</p>
                  <p className="font-display text-2xl font-bold mt-0.5">
                    {formatIDR(totalAmount)}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-amber-300 text-sm font-semibold">
                  <Clock className="w-4 h-4" />
                  <span>Batas waktu {timerText}</span>
                </div>
              </div>

              {paymentMethod === 'QRIS' ? (
                <div className="space-y-4">
                  <QrisPaymentCard
                    seed={`${paymentRef}-${totalAmount}-${vehicle.id}`}
                    amount={totalAmount}
                    refCode={paymentRef}
                  />
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs sm:text-sm text-slate-700 space-y-1.5 max-w-lg mx-auto">
                    <p className="font-semibold text-slate-900">
                      Cara Pembayaran QRIS:
                    </p>
                    <p>1. Buka aplikasi m-banking atau e-wallet Anda (BCA, Mandiri, BNI, GoPay, OVO, DANA).</p>
                    <p>2. Pindai kode QRIS di atas dan pastikan nominal <span className="font-semibold tabular-nums">{formatIDR(totalAmount)}</span>.</p>
                    <p>3. Setelah berhasil, klik <span className="font-semibold">Saya Sudah Bayar &amp; Konfirmasi</span> atau kirim bukti ke WA Admin ({ADMIN_WHATSAPP_DISPLAY}).</p>
                    <p className="text-[11px] text-amber-800 pt-1">
                      Catatan: QRIS ini adalah tampilan pembayaran simulasi. Mohon konfirmasi bukti transfer langsung ke WhatsApp Admin ({ADMIN_WHATSAPP_DISPLAY}).
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 max-w-lg mx-auto">
                  <div>
                    <p className="text-xs text-slate-500">
                      {PAYMENT_METHOD_LABELS[paymentMethod].label}
                    </p>
                    <p className="text-sm font-medium text-slate-700 mt-0.5">
                      {paymentMethod === 'CARD'
                        ? 'Verifikasi pembayaran kartu kredit / debit instan'
                        : 'Nomor Pembayaran / Merchant OtoKlikAja'}
                    </p>
                  </div>

                  {paymentMethod !== 'CARD' && (
                    <div className="flex items-center justify-between gap-3 bg-white border border-slate-300 rounded-lg px-4 py-3">
                      <span className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                        {vaOrAccountNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(vaOrAccountNumber.replace(/\s+/g, ''), 'acc')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedAcc ? 'Tersalin' : 'Salin'}
                      </button>
                    </div>
                  )}

                  <div className="text-xs sm:text-sm text-slate-600 space-y-1">
                    <p>
                      Nominal transfer: <span className="font-semibold text-slate-900 tabular-nums">{formatIDR(totalAmount)}</span>
                    </p>
                    <p>
                      Ref transaksi: <span className="font-mono text-slate-800">{paymentRef}</span>
                    </p>
                    <p className="text-[11px] text-amber-800 pt-1">
                      Setelah melakukan pembayaran, tekan tombol konfirmasi di bawah lalu kirim bukti transfer ke WA Admin ({ADMIN_WHATSAPP_DISPLAY}).
                    </p>
                  </div>
                </div>
              )}

              <div className="text-center">
                <a
                  href={buildWhatsappUrl(ADMIN_WHATSAPP_NUMBER, prePaymentWaMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                >
                  <MessageCircle className="w-4 h-4" />
                  Butuh bantuan / kirim bukti ke WA Admin ({ADMIN_WHATSAPP_DISPLAY})
                </a>
              </div>

              {errorMsg && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {errorMsg}
                </p>
              )}
            </div>
          ) : (
            <form id="booking-form" onSubmit={handleProceedToPayment} className="space-y-6">
              {/* Item Mini Summary */}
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
                    {vehicle.category} · {vehicle.condition || 'Sangat Baik'} · {vehicle.ownerName || 'Mitra OtoKlikAja'}
                  </p>
                  <p className="font-display text-base font-bold text-slate-900 truncate">
                    {vehicle.name}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                    {formatIDR(vehicle.dailyRate)}/hari
                    {vehicle.driverFeePerDay > 0
                      ? ` · Antar +${formatIDR(vehicle.driverFeePerDay)}`
                      : ' · Gratis antar'}
                    {vehicle.deposit && vehicle.deposit > 0
                      ? ` · Deposit ${formatIDR(vehicle.deposit)} (dibayar saat serah terima)`
                      : ''}
                  </p>
                </div>
              </div>

              {/* Customer & Rental Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Nama lengkap penyewa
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
                    Nomor WhatsApp penyewa
                  </span>
                  <input
                    required
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal mulai sewa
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
                    Alamat pengantaran / lokasi ambil
                  </span>
                  <input
                    required
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder={
                      useDelivery
                        ? 'Contoh: Jl. Sam Ratulangi No. 12, Wenang, Manado'
                        : `Contoh: Ambil di ${vehicle.locationLabel || 'titik mitra Manado'}`
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Catatan / patokan lokasi
                  </span>
                  <input
                    type="text"
                    value={dropoffLocation}
                    onChange={(e) => setDropoffLocation(e.target.value)}
                    placeholder="Contoh: Depan minimarket, jam serah terima 09.00 WITA"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </label>
              </div>

              {/* Service Options */}
              <div className="flex flex-wrap items-center gap-5 py-2 border-y border-slate-100 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useDelivery}
                    onChange={(e) => setUseDelivery(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span className="text-slate-800">
                    Antar ke lokasi (+{formatIDR(vehicle.driverFeePerDay)})
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeProtection}
                    onChange={(e) => setIncludeProtection(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span className="text-slate-800">
                    Proteksi kerusakan alat (+{formatIDR(PROTECTION_PER_DAY)}/hari)
                  </span>
                </label>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-teal-700" />
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Pilih Metode Pembayaran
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
              </div>

              {/* Price Breakdown */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>
                    Sewa alat ({days} hari × {formatIDR(vehicle.dailyRate)})
                  </span>
                  <span>{formatIDR(basePrice)}</span>
                </div>
                {useDelivery && (
                  <div className="flex justify-between text-slate-600">
                    <span>Biaya antar ke lokasi</span>
                    <span>{formatIDR(deliveryFee)}</span>
                  </div>
                )}
                {includeProtection && (
                  <div className="flex justify-between text-slate-600">
                    <span>Proteksi kerusakan alat ({days} hari)</span>
                    <span>{formatIDR(protectionFee)}</span>
                  </div>
                )}
                <div className="flex justify-between font-display font-bold text-base text-slate-900 pt-2 border-t border-slate-200">
                  <span>Total Pembayaran</span>
                  <span>{formatIDR(totalAmount)}</span>
                </div>
                {vehicle.deposit && vehicle.deposit > 0 && (
                  <p className="text-[11px] text-slate-500 pt-1">
                    Deposit jaminan {formatIDR(vehicle.deposit)} dibayarkan terpisah saat serah terima dan dikembalikan penuh setelah barang kembali dengan baik.
                  </p>
                )}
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
        {step === 'form' && (
          <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="tabular-nums">
              <p className="text-xs text-slate-500">
                Langkah 1 dari 2 · {PAYMENT_METHOD_LABELS[paymentMethod].label}
              </p>
              <p className="font-display text-lg font-bold text-slate-900">
                {formatIDR(totalAmount)}
              </p>
            </div>
            <button
              type="submit"
              form="booking-form"
              className="min-h-[46px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Lanjut ke Pembayaran
            </button>
          </div>
        )}

        {step === 'payment' && (
          <div className="px-5 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep('form');
              }}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmPayment}
              className="min-h-[46px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Memproses Pesanan...' : 'Saya Sudah Bayar & Konfirmasi'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
