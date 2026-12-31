import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Heart,
  Loader2,
  MessageCircle,
  Star,
  Store,
  Trash2,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import {
  Booking,
  BookingStatus,
  hasCustomerAccess,
  PAYMENT_METHOD_LABELS,
  Review,
  STATUS_LABELS,
  UserProfile,
  Vehicle,
  WhatsappLog,
} from '../types';
import { formatDateTime, formatIDR, formatShortDate } from '../utils/format';
import {
  ADMIN_WHATSAPP_NUMBER,
  buildWhatsappUrl,
  WHATSAPP_TYPE_LABELS,
} from '../utils/whatsapp';
import {
  cancelCustomerBooking,
  submitReviewAndUpdateRating,
  updateCustomerProfile,
} from '../services/firestoreService';
import { VehicleImage } from './VehicleImage';

interface OrdersViewProps {
  bookings: Booking[];
  whatsappLogs: WhatsappLog[];
  vehicles: Vehicle[];
  reviews: Review[];
  favoriteIds: Set<string>;
  userSignedIn: boolean;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  loading: boolean;
  onSignIn: () => void;
  onTrackBooking: (booking: Booking) => void;
  onGoToFleet: () => void;
  onGoToPartner: () => void;
  onOpenCustomerSignup?: () => void;
  onBookVehicle: (vehicle: Vehicle) => void;
  onToggleFavorite: (vehicleId: string) => void;
  onReviewSubmitted: () => Promise<void>;
  onProfileUpdated: (next: UserProfile) => void;
  onSlotsChanged: () => Promise<void>;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  bookings,
  whatsappLogs,
  vehicles,
  reviews,
  favoriteIds,
  userSignedIn,
  userProfile,
  loading,
  onSignIn,
  onGoToFleet,
  onGoToPartner,
  onOpenCustomerSignup,
  onBookVehicle,
  onToggleFavorite,
  onReviewSubmitted,
  onProfileUpdated,
  onSlotsChanged,
}) => {
  const [subTab, setSubTab] = useState<'orders' | 'favorites' | 'whatsapp' | 'profile'>('orders');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'ALL'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  // Review modal state
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const isDualRolePartner = userProfile?.role === 'partner' && hasCustomerAccess(userProfile);

  // Profile form state
  const [profName, setProfName] = useState(userProfile?.displayName || '');
  const [profPhone, setProfPhone] = useState(userProfile?.phone || '');
  const [profAddress, setProfAddress] = useState(
    userProfile?.customerAddress || (userProfile?.role === 'partner' ? '' : userProfile?.address) || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setProfName(userProfile?.displayName || '');
    setProfPhone(userProfile?.phone || '');
    setProfAddress(
      userProfile?.customerAddress || (userProfile?.role === 'partner' ? '' : userProfile?.address) || ''
    );
  }, [userProfile]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'ALL') return bookings;
    return bookings.filter((b) => b.status === statusFilter);
  }, [bookings, statusFilter]);

  const favoriteItems = useMemo(
    () => vehicles.filter((v) => favoriteIds.has(v.id)),
    [vehicles, favoriteIds]
  );

  if (!userSignedIn) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 mb-2">
          Console Penyewa SewaKlikAja
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Masuk dengan akun Google penyewa untuk melihat riwayat sewa, barang favorit, notifikasi WhatsApp, ulasan, dan profil Anda.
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

  if (userProfile?.role === 'partner' && !hasCustomerAccess(userProfile)) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <Store className="w-10 h-10 text-teal-700 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Akun Ini Terdaftar sebagai Mitra
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Anda dapat langsung mengaktifkan peran <strong>Penyewa</strong> pada akun Gmail yang sama untuk mulai menyewa barang, menyimpan favorit, dan melihat riwayat pesanan.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {onOpenCustomerSignup && (
            <button
              type="button"
              onClick={onOpenCustomerSignup}
              className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Aktifkan Akun Penyewa
            </button>
          )}
          <button
            type="button"
            onClick={onGoToPartner}
            className="min-h-[44px] px-6 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Buka Console Mitra
          </button>
        </div>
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
    setFeedback('');
    try {
      await cancelCustomerBooking(bookingId);
      await onSlotsChanged();
      setFeedback('Pesanan dibatalkan dan jadwal barang telah dibuka kembali.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBooking) return;
    if (reviewComment.trim().length < 5) {
      setReviewError('Mohon tulis ulasan singkat minimal 5 karakter.');
      return;
    }
    setSubmittingReview(true);
    setReviewError('');
    try {
      await submitReviewAndUpdateRating({
        booking: reviewBooking,
        rating: reviewRating,
        comment: reviewComment,
        existingReviewsForVehicle: reviews.filter(
          (r) => r.vehicleId === reviewBooking.vehicleId
        ),
      });
      await onReviewSubmitted();
      setReviewBooking(null);
      setReviewRating(5);
      setReviewComment('');
      setFeedback('Terima kasih! Ulasan dan rating Anda berhasil diterbitkan.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim ulasan.';
      setReviewError(
        msg.startsWith('{')
          ? 'Ulasan hanya dapat dikirim sekali untuk pesanan berstatus selesai.'
          : msg
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    setSavingProfile(true);
    setFeedback('');
    try {
      await updateCustomerProfile(
        userProfile.uid,
        {
          displayName: profName,
          phone: profPhone,
          address: profAddress,
        },
        isDualRolePartner
      );
      onProfileUpdated({
        ...userProfile,
        displayName: profName.trim(),
        phone: profPhone.trim(),
        customerAddress: profAddress.trim(),
        ...(isDualRolePartner ? {} : { address: profAddress.trim() }),
      });
      setFeedback('Profil penyewa berhasil diperbarui.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Console Penyewa
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {bookings.length} riwayat sewa · {favoriteItems.length} favorit · {whatsappLogs.length} log WA
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'orders', label: 'Riwayat Sewa' },
              { id: 'favorites', label: `Favorit (${favoriteItems.length})` },
              { id: 'whatsapp', label: 'Log WhatsApp' },
              { id: 'profile', label: 'Profil' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[38px] px-3.5 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-teal-900 bg-teal-50 border border-teal-200 rounded-lg">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading && subTab === 'orders' ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div key={n} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : subTab === 'orders' ? (
        <div className="space-y-4">
          {bookings.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500 tabular-nums">
                Menampilkan {filteredBookings.length} pesanan
              </p>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as BookingStatus | 'ALL')}
                aria-label="Filter status pesanan"
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
              >
                <option value="ALL">Semua Status</option>
                <option value="confirmed">Dikonfirmasi</option>
                <option value="en_route">Sedang Diantar</option>
                <option value="active">Sedang Disewa</option>
                <option value="completed">Selesai</option>
                <option value="cancelled">Dibatalkan</option>
              </select>
            </div>
          )}

          {filteredBookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="font-display text-base font-semibold text-slate-900 mb-1">
                {bookings.length === 0 ? 'Belum ada pesanan sewa' : 'Tidak ada pesanan pada status ini'}
              </p>
              <p className="text-sm text-slate-600 mb-4">
                Pilih alat atau barang di Beranda untuk memulai pemesanan instan pertama Anda.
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
              {filteredBookings.map((b) => {
                const statusMeta = STATUS_LABELS[b.status];
                const canCancel = b.status === 'confirmed' || b.status === 'en_route';
                const canReview = b.status === 'completed' && !b.reviewSubmitted;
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
                        {b.hasIdCard && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-teal-700 font-medium">Jaminan terlampir</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                        {b.vehicleName}{' '}
                        <span className="text-sm font-normal text-slate-500 tabular-nums">
                          ({b.quantity || 1} unit · {b.vehiclePlate})
                        </span>
                      </h3>

                      <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
                        {formatShortDate(b.startDate)} – {formatShortDate(b.endDate)} ({b.days} hari) ·{' '}
                        {b.withDriver ? `Antar Kurir: ${b.driverName}` : 'Ambil Sendiri'}
                      </p>
                      <p className="text-xs text-slate-600">
                        Alamat: <span className="font-medium text-slate-800">{b.pickupLocation}</span>
                        {b.dropoffLocation ? ` · Catatan: ${b.dropoffLocation}` : ''}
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
                        {canReview && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewBooking(b);
                              setReviewRating(5);
                              setReviewComment('');
                              setReviewError('');
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            Tulis Ulasan
                          </button>
                        )}
                        {b.reviewSubmitted && (
                          <span className="text-xs font-medium text-teal-700 px-2">
                            Ulasan terkirim
                          </span>
                        )}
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
          )}
        </div>
      ) : subTab === 'favorites' ? (
        favoriteItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <Heart className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-display text-base font-semibold text-slate-900">
              Belum ada barang favorit tersimpan
            </p>
            <p className="text-sm text-slate-600">
              Tekan ikon hati di Beranda untuk menyimpan alat atau barang yang ingin Anda sewa nanti.
            </p>
            <button
              type="button"
              onClick={onGoToFleet}
              className="min-h-[40px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
            >
              Jelajahi Beranda
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {favoriteItems.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 border-b border-slate-100">
                  <VehicleImage
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={item.name}
                  />
                </div>
                <div className="p-4 flex flex-col flex-1 gap-2">
                  <p className="text-xs text-slate-500">
                    {item.category} · {item.ownerName || 'Mitra SewaKlikAja'}
                  </p>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {item.name}
                  </h3>
                  <p className="font-display text-lg font-bold text-slate-900 tabular-nums mt-auto">
                    {formatIDR(item.dailyRate)}
                    <span className="text-xs font-normal text-slate-500"> /hari</span>
                  </p>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onBookVehicle(item)}
                      className="flex-1 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                    >
                      Sewa Sekarang
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(item.id)}
                      aria-label="Hapus dari favorit"
                      className="min-h-[40px] px-3 py-2 text-slate-500 border border-slate-200 rounded-lg hover:text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : subTab === 'whatsapp' ? (
        whatsappLogs.length === 0 ? (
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
        )
      ) : (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-5 max-w-xl space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserIcon className="w-4 h-4 text-teal-700" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Profil Penyewa
            </h2>
          </div>

          <div className="space-y-3 text-sm">
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">Email Akun</span>
              <input
                type="email"
                disabled
                value={userProfile?.email || ''}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-50 text-slate-500 border border-slate-200 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</span>
              <input
                required
                type="text"
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">Nomor WhatsApp</span>
              <input
                required
                type="tel"
                value={profPhone}
                onChange={(e) => setProfPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full min-h-[40px] px-3 py-2 font-mono tabular-nums border border-slate-200 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">
                Alamat Pengantaran Utama (Manado)
              </span>
              <textarea
                rows={2}
                value={profAddress}
                onChange={(e) => setProfAddress(e.target.value)}
                placeholder="Contoh: Jl. Sam Ratulangi No. 12, Wenang, Manado"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            Simpan Profil
          </button>
        </form>
      )}

      {/* Review Modal */}
      {reviewBooking && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tulis Ulasan Penyewa"
        >
          <form
            onSubmit={handleSubmitReview}
            className="bg-white w-full sm:max-w-md max-h-[82vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl sm:rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Beri Rating &amp; Ulasan
                </h3>
                <p className="text-xs text-slate-500">
                  {reviewBooking.vehicleName} · {reviewBooking.bookingCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewBooking(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">
                  Rating Anda
                </span>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`${star} bintang`}
                      className="p-1.5 cursor-pointer"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          star <= reviewRating
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-sm font-semibold text-slate-900 tabular-nums ml-1">
                    {reviewRating}/5
                  </span>
                </div>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1">
                  Pengalaman menyewa barang ini
                </span>
                <textarea
                  required
                  rows={3}
                  maxLength={400}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Bagaimana kondisi alat, ketepatan waktu, dan pelayanan mitra?"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </label>

              {reviewError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {reviewError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReviewBooking(null)}
                className="min-h-[40px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="min-h-[40px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submittingReview && <Loader2 className="w-4 h-4 animate-spin" />}
                Kirim Ulasan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
