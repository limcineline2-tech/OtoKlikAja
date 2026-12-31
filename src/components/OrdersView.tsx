import React, { useState } from 'react';
import {
  Copy,
  MapPin,
  MessageCircle,
  XCircle,
} from 'lucide-react';
import {
  Booking,
  PAYMENT_METHOD_LABELS,
  STATUS_LABELS,
  WhatsappLog,
} from '../types';
import { formatDateTime, formatIDR, formatShortDate } from '../utils/format';
import {
  ADMIN_WHATSAPP_NUMBER,
  buildWhatsappUrl,
  WHATSAPP_TYPE_LABELS,
} from '../utils/whatsapp';
import { cancelCustomerBooking } from '../services/firestoreService';

interface OrdersViewProps {
  bookings: Booking[];
  whatsappLogs: WhatsappLog[];
  userSignedIn: boolean;
  isAdmin: boolean;
  loading: boolean;
  onSignIn: () => void;
  onTrackBooking: (booking: Booking) => void;
  onGoToFleet: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  bookings,
  whatsappLogs,
  userSignedIn,
  isAdmin,
  loading,
  onSignIn,
  onTrackBooking,
  onGoToFleet,
}) => {
  const [subTab, setSubTab] = useState<'orders' | 'whatsapp'>('orders');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  if (!userSignedIn) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 mb-2">
          Riwayat Pesanan &amp; Konfirmasi WhatsApp
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Masuk dengan akun Google Anda untuk melihat transaksi pembayaran instan dan membuka riwayat notifikasi konfirmasi WhatsApp Anda.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
        >
          Masuk dengan Google
        </button>
      </div>
    );
  }

  const handleCopy = async (id: string, body: string) => {
    try {
      await navigator.clipboard.writeText(body);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    try {
      await cancelCustomerBooking(bookingId);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Pesanan Saya
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {bookings.length} pesanan · {whatsappLogs.length} notifikasi WhatsApp tercatat
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`min-h-[38px] px-4 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'orders'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Pesanan
          </button>
          <button
            type="button"
            onClick={() => setSubTab('whatsapp')}
            className={`min-h-[38px] px-4 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'whatsapp'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Log WhatsApp
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : subTab === 'orders' ? (
        bookings.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="font-display text-base font-semibold text-slate-900 mb-1">
              Belum ada pesanan sewa
            </p>
            <p className="text-sm text-slate-600 mb-4">
              Pilih alat atau barang di beranda untuk memulai pemesanan instan pertama Anda.
            </p>
            <button
              type="button"
              onClick={onGoToFleet}
              className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
            >
              Buka Beranda
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => {
              const statusMeta = STATUS_LABELS[b.status];
              const canCancel = b.status === 'confirmed' || b.status === 'en_route';
              const waLog = whatsappLogs.find((w) => w.bookingId === b.id);

              return (
                <article
                  key={b.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {b.bookingCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{PAYMENT_METHOD_LABELS[b.paymentMethod]?.label || b.paymentMethod}</span>
                    </div>

                    <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                      {b.vehicleName}{' '}
                      <span className="text-sm font-normal text-slate-500">
                        ({b.vehiclePlate})
                      </span>
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
                      {formatShortDate(b.startDate)} – {formatShortDate(b.endDate)} ({b.days} hari) · {b.withDriver ? `Antar Kurir: ${b.driverName}` : 'Ambil Sendiri'}
                    </p>
                    <p className="text-xs text-slate-600">
                      Penyewa: <span className="font-medium text-slate-800">{b.customerName}</span> ({b.customerPhone})
                    </p>
                    <p className="text-xs text-slate-600">
                      Alamat: <span className="font-medium text-slate-800">{b.pickupLocation}</span> · Catatan: <span className="font-medium text-slate-800">{b.dropoffLocation}</span>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                    <div className="text-left lg:text-right tabular-nums">
                      <p className="text-xs text-slate-500">Total Lunas</p>
                      <p className="font-display text-lg font-bold text-slate-900">
                        {formatIDR(b.totalAmount)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {waLog && (
                        <a
                          href={buildWhatsappUrl(ADMIN_WHATSAPP_NUMBER, waLog.messageBody)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WA Admin
                        </a>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancellingId === b.id}
                          onClick={() => handleCancel(b.id)}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {cancellingId === b.id ? 'Membatalkan...' : 'Batalkan'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : whatsappLogs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
          Belum ada notifikasi WhatsApp. Pesan konfirmasi akan otomatis tersimpan setelah Anda menyelesaikan pembayaran instan.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {whatsappLogs.map((log) => (
            <article
              key={log.id}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900">
                    {log.bookingCode}
                  </span>
                  <span>
                    {WHATSAPP_TYPE_LABELS[log.messageType] || log.messageType}
                  </span>
                </div>
                <p className="text-xs text-slate-500 tabular-nums">
                  Kepada {log.recipientName} ({log.recipientPhone}) · {formatDateTime(log.createdAt)}
                </p>
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-3">
                  {log.messageBody}
                </pre>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopy(log.id, log.messageBody)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedId === log.id ? 'Pesan tersalin' : 'Salin teks'}
                </button>
                <a
                  href={buildWhatsappUrl(log.recipientPhone, log.messageBody)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Buka WhatsApp
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
