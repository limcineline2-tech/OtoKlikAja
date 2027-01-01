import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  Store,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { MANADO_DEFAULT_ROUTE } from '../data/fleetData';
import { PARTNER_TERMS_VERSION } from '../data/partnerTerms';
import {
  hasCustomerAccess,
  ID_CARD_TYPES,
  IdCardType,
  PartnerStore,
  UserProfile,
} from '../types';
import {
  activateCustomerRole,
  registerCustomerProfile,
  registerPartnerStore,
} from '../services/firestoreService';
import { compressImageFile } from '../utils/imageUpload';
import { LocationMapPicker } from './LocationMapPicker';
import { GoogleGlyph } from './GoogleGlyph';
import { PartnerTermsModal } from './PartnerTermsModal';

interface RoleOnboardingModalProps {
  user: User | null;
  existingProfile: UserProfile | null;
  initialMode?: 'login' | 'signup';
  initialRole: 'customer' | 'partner';
  allowClose: boolean;
  authError?: string;
  platformFeeRate?: number;
  onRequireSignIn: (selectedRole: 'customer' | 'partner') => Promise<boolean>;
  onRedirectSignIn?: (selectedRole: 'customer' | 'partner') => Promise<void>;
  onSignOut: () => Promise<void>;
  onGoToExistingConsole: (role: 'customer' | 'partner' | 'admin') => void;
  onCompleted: (profile: UserProfile, partner?: PartnerStore) => void;
  onClose: () => void;
}

export const RoleOnboardingModal: React.FC<RoleOnboardingModalProps> = ({
  user,
  existingProfile,
  initialMode = 'login',
  initialRole,
  allowClose,
  authError,
  platformFeeRate = 10,
  onRequireSignIn,
  onRedirectSignIn,
  onSignOut,
  onGoToExistingConsole,
  onCompleted,
  onClose,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [selectedRole, setSelectedRole] = useState<'customer' | 'partner'>(initialRole);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const [storeName, setStoreName] = useState('');
  const [description, setDescription] = useState('');
  const [locationLabel, setLocationLabel] = useState(MANADO_DEFAULT_ROUTE.pickup.label);
  const [locationLat, setLocationLat] = useState(MANADO_DEFAULT_ROUTE.pickup.lat);
  const [locationLng, setLocationLng] = useState(MANADO_DEFAULT_ROUTE.pickup.lng);

  const [idCardType, setIdCardType] = useState<IdCardType>('KTP');
  const [idCardImage, setIdCardImage] = useState('');
  const [idCardSizeKB, setIdCardSizeKB] = useState<number | null>(null);
  const [uploadingId, setUploadingId] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const lastPrefilledUidRef = useRef<string | null>(user?.uid ?? null);
  const prefilledPartnerToCustomerRef = useRef(false);

  useEffect(() => {
    setAuthMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setSelectedRole(initialRole);
  }, [initialRole]);

  const canActivateCustomerOnPartnerAccount = Boolean(
    user &&
      existingProfile &&
      existingProfile.role === 'partner' &&
      !hasCustomerAccess(existingProfile) &&
      selectedRole === 'customer'
  );

  // Prefill name only once when a Google account connects/changes, never fight user edits
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (nextUid && nextUid !== lastPrefilledUidRef.current) {
      lastPrefilledUidRef.current = nextUid;
      if (user?.displayName) {
        setDisplayName((prev) => prev || user.displayName || '');
      }
    } else if (!nextUid) {
      lastPrefilledUidRef.current = null;
      prefilledPartnerToCustomerRef.current = false;
    }
  }, [user?.uid, user?.displayName]);

  // If a signed-in Google user has no profile yet while in Login mode, smoothly prompt them to finish Signup
  useEffect(() => {
    if (user && !existingProfile && authMode === 'login') {
      setAuthMode('signup');
    }
  }, [user, existingProfile, authMode]);

  // Prefill existing partner details once when activating customer role on the same account
  useEffect(() => {
    if (canActivateCustomerOnPartnerAccount && existingProfile) {
      if (authMode === 'login') {
        setAuthMode('signup');
      }
      if (!prefilledPartnerToCustomerRef.current) {
        prefilledPartnerToCustomerRef.current = true;
        setDisplayName((prev) => prev || existingProfile.displayName || '');
        setPhone((prev) => prev || existingProfile.phone || '');
        setAddress((prev) => prev || existingProfile.customerAddress || '');
      }
    } else if (!canActivateCustomerOnPartnerAccount) {
      prefilledPartnerToCustomerRef.current = false;
    }
  }, [canActivateCustomerOnPartnerAccount, existingProfile, authMode]);

  const isRoleConflict =
    Boolean(user && existingProfile) &&
    existingProfile?.role !== 'admin' &&
    existingProfile?.role !== selectedRole &&
    !canActivateCustomerOnPartnerAccount;

  const isAlreadyMatchingRole =
    Boolean(user && existingProfile) &&
    (existingProfile?.role === 'admin' ||
      (selectedRole === 'partner' && existingProfile?.role === 'partner') ||
      (selectedRole === 'customer' && hasCustomerAccess(existingProfile)));

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSigningIn(true);
    try {
      await onRequireSignIn(selectedRole);
    } finally {
      setSigningIn(false);
    }
  };

  const handlePickIdCard = async (file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    setUploadingId(true);
    try {
      const { dataUrl, sizeKB } = await compressImageFile(file);
      setIdCardImage(dataUrl);
      setIdCardSizeKB(sizeKB);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memproses foto identitas.'
      );
    } finally {
      setUploadingId(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      setSigningIn(true);
      try {
        await onRequireSignIn(selectedRole);
      } finally {
        setSigningIn(false);
      }
      return;
    }

    if (phone.replace(/\D/g, '').length < 9) {
      setErrorMsg('Mohon masukkan nomor WhatsApp aktif (minimal 9 digit).');
      return;
    }

    if (selectedRole === 'partner') {
      if (storeName.trim().length < 2) {
        setErrorMsg('Mohon isi nama toko / usaha sewa Anda (minimal 2 karakter).');
        return;
      }
      if (uploadingId) {
        setErrorMsg('Mohon tunggu proses kompresi foto identitas selesai.');
        return;
      }
      if (!idCardImage) {
        setErrorMsg('Mohon unggah foto KTP / identitas pemilik untuk verifikasi admin.');
        return;
      }
      if (!termsAccepted) {
        setErrorMsg('Anda wajib membaca dan menyetujui Syarat & Kebijakan Mitra terlebih dahulu.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (selectedRole === 'customer') {
        if (canActivateCustomerOnPartnerAccount && existingProfile) {
          const profile = await activateCustomerRole(existingProfile, {
            displayName: displayName.trim() || existingProfile.displayName || user.displayName || 'Penyewa',
            phone,
            address: address.trim() || 'Manado',
          });
          onCompleted(profile);
        } else {
          const profile = await registerCustomerProfile(user, {
            displayName: displayName.trim() || user.displayName || 'Penyewa',
            phone,
            address: address.trim() || 'Manado',
          });
          onCompleted(profile);
        }
      } else {
        const { profile, partner } = await registerPartnerStore(user, {
          displayName: displayName.trim() || user.displayName || storeName.trim(),
          storeName,
          description:
            description.trim() ||
            'Menyediakan alat dan barang sewa terawat di area Manado & sekitarnya.',
          whatsappPhone: phone,
          locationLabel:
            locationLabel.trim() || `${locationLat.toFixed(5)}, ${locationLng.toFixed(5)}`,
          locationLat,
          locationLng,
          idCardType,
          idCardImage,
          termsAccepted,
          termsVersion: PARTNER_TERMS_VERSION,
        });
        onCompleted(profile, partner);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pendaftaran akun.';
      setErrorMsg(
        msg.startsWith('{')
          ? 'Pendaftaran ditolak oleh sistem keamanan. Pastikan email Google Anda terverifikasi.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  const roleLabel = selectedRole === 'partner' ? 'Mitra' : 'Penyewa';
  const existingRoleLabel =
    existingProfile?.role === 'partner' ? 'Mitra' : 'Penyewa';
  const displayedError = errorMsg || authError || '';

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Masuk atau Daftar Akun SewaKlikAja"
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[82vh] sm:max-h-[88vh] rounded-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo-mark.png"
              alt="Logo SewaKlikAja"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                {canActivateCustomerOnPartnerAccount
                  ? 'Aktifkan Peran Penyewa'
                  : authMode === 'login'
                    ? `Masuk sebagai ${roleLabel}`
                    : selectedRole === 'partner'
                      ? 'Daftar Akun Mitra Baru'
                      : 'Daftar Akun Penyewa Baru'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Masuk atau daftar dengan akun Gmail. Akun Mitra juga dapat mengaktifkan peran Penyewa dengan Gmail yang sama.
              </p>
            </div>
          </div>
          {allowClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela akun"
              className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {/* Login vs Signup Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setAuthMode('login');
              }}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-4 h-4" />
              Masuk Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setAuthMode('signup');
              }}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Daftar Baru
            </button>
          </div>

          {/* Separated Role Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setSelectedRole('customer');
              }}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                selectedRole === 'customer'
                  ? 'border-teal-700 bg-teal-50/70'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShoppingBag className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Sebagai Penyewa</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Sewa alat &amp; barang di Manado, simpan favorit, upload KTP aman, dan beri ulasan.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setSelectedRole('partner');
              }}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                selectedRole === 'partner'
                  ? 'border-teal-700 bg-teal-50/70'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Store className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Sebagai Mitra</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Tayangkan barang langsung ke beranda, atur stok, jadwal blokir, dan pesanan masuk.
              </p>
            </button>
          </div>

          {isRoleConflict ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 text-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Akun Google ini sudah terdaftar sebagai {existingRoleLabel}
                  </p>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Sesuai aturan marketplace SewaKlikAja, akun Penyewa dan akun Mitra dipisahkan. Email{' '}
                    <span className="font-medium">{existingProfile?.email}</span> tidak dapat dipakai sebagai{' '}
                    {roleLabel}. Silakan keluar dan gunakan akun Gmail berbeda untuk peran {roleLabel}.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (existingProfile) {
                      onGoToExistingConsole(existingProfile.role);
                    }
                  }}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <span>Buka Console {existingRoleLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSignOut();
                    setErrorMsg('');
                  }}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Ganti Akun Gmail
                </button>
              </div>
            </div>
          ) : isAlreadyMatchingRole && existingProfile ? (
            <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 space-y-3 text-sm text-teal-950">
              <div className="space-y-1">
                <p className="font-semibold">
                  Anda sudah masuk sebagai{' '}
                  {existingProfile.role === 'admin'
                    ? 'Admin'
                    : existingProfile.role === 'partner' && hasCustomerAccess(existingProfile)
                      ? 'Mitra & Penyewa'
                      : existingRoleLabel}{' '}
                  ({existingProfile.email})
                </p>
                {existingProfile.role === 'admin' && authMode === 'signup' && (
                  <p className="text-xs text-teal-900 leading-relaxed">
                    Untuk mendaftar akun {roleLabel} baru, silakan keluar dan hubungkan akun Gmail yang berbeda.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onGoToExistingConsole(
                      existingProfile.role === 'admin' ? 'admin' : selectedRole
                    )
                  }
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <span>
                    Buka{' '}
                    {existingProfile.role === 'admin'
                      ? 'Panel Admin'
                      : `Console ${roleLabel}`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSignOut();
                    setErrorMsg('');
                  }}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Ganti Akun Gmail
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : authMode === 'login' ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-center space-y-4">
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Masuk dengan Gmail ({roleLabel})
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  {selectedRole === 'partner'
                    ? 'Akses Console Mitra untuk kelola katalog barang, blokir jadwal, konfirmasi pesanan masuk, dan pantau pendapatan.'
                    : 'Akses Console Penyewa untuk melihat riwayat pesanan, barang favorit, log WhatsApp, dan menulis ulasan.'}
                </p>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleLogin()}
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2.5 px-6 py-2.5 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg shadow-xs hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                ) : (
                  <GoogleGlyph className="w-4 h-4" />
                )}
                <span>Masuk dengan Gmail sebagai {roleLabel}</span>
              </button>

              <p className="text-[11px] text-slate-500">
                Belum punya akun {roleLabel}?{' '}
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className="font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  Daftar baru di sini
                </button>
                . Pilih akun Gmail Anda (akun admin terdaftar juga dapat masuk lewat tombol ini).
              </p>

              {displayedError && (
                <div className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 space-y-2">
                  <p>{displayedError}</p>
                  {onRedirectSignIn && (
                    <button
                      type="button"
                      onClick={() => void onRedirectSignIn(selectedRole)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 underline hover:text-teal-900 cursor-pointer"
                    >
                      Gunakan Mode Halaman Penuh (Redirect)
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form id="role-onboarding-form" onSubmit={handleSubmit} className="space-y-4">
              {!user ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Langkah 1: hubungkan akun Gmail yang akan didaftarkan sebagai{' '}
                      <span className="font-semibold text-slate-900">{roleLabel}</span>.
                    </p>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => void handleGoogleLogin()}
                      className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg shadow-xs hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {signingIn ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" />
                      ) : (
                        <GoogleGlyph className="w-3.5 h-3.5" />
                      )}
                      <span>Hubungkan Gmail</span>
                    </button>
                  </div>

                  {displayedError && (
                    <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 space-y-1.5">
                      <p>{displayedError}</p>
                      {onRedirectSignIn && (
                        <button
                          type="button"
                          onClick={() => void onRedirectSignIn(selectedRole)}
                          className="text-xs font-semibold text-teal-800 underline hover:text-teal-900 cursor-pointer"
                        >
                          Gunakan Mode Halaman Penuh (Redirect)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0 text-xs text-teal-950">
                      <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                      <span className="truncate">
                        Gmail terhubung: <strong>{user.email}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await onSignOut();
                        setErrorMsg('');
                      }}
                      className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ganti Akun
                    </button>
                  </div>
                  {canActivateCustomerOnPartnerAccount && existingProfile && (
                    <p className="text-xs text-teal-900 bg-teal-50/70 border border-teal-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                      Akun ini sudah aktif sebagai Mitra{' '}
                      {existingProfile.storeName ? <strong>({existingProfile.storeName})</strong> : null}.
                      Lengkapi alamat pengantaran di bawah untuk juga mengaktifkan peran <strong>Penyewa</strong> pada akun Gmail yang sama.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    {selectedRole === 'partner' ? 'Nama pemilik / pengelola' : 'Nama lengkap penyewa'}
                  </span>
                  <input
                    required
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Nomor WhatsApp aktif
                  </span>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full min-h-[42px] px-3 py-2 font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </label>

                {selectedRole === 'customer' ? (
                  <label className="block sm:col-span-2">
                    <span className="block text-xs font-medium text-slate-700 mb-1">
                      Alamat pengantaran utama (Manado &amp; sekitarnya)
                    </span>
                    <input
                      required
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Contoh: Jl. Sam Ratulangi No. 12, Wenang, Manado"
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </label>
                ) : (
                  <>
                    <label className="block sm:col-span-2">
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Toko / Usaha Sewa
                      </span>
                      <input
                        required
                        type="text"
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="Contoh: Lensa Manado Rental"
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </label>

                    <label className="block sm:col-span-2">
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        Deskripsi singkat toko
                      </span>
                      <textarea
                        rows={2}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Contoh: Penyewaan kamera, lensa, dan lighting studio di pusat Kota Manado."
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </label>

                    <LocationMapPicker
                      lat={locationLat}
                      lng={locationLng}
                      locationLabel={locationLabel}
                      onChangeCoords={(nextLat, nextLng) => {
                        setLocationLat(nextLat);
                        setLocationLng(nextLng);
                      }}
                      onChangeLabel={setLocationLabel}
                    />

                    {/* Partner KTP / Identity Verification Upload */}
                    <div className="sm:col-span-2 pt-3 border-t border-slate-200 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                            <span>Verifikasi Identitas Pemilik (Wajib)</span>
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                            Foto KTP disimpan aman dan privat — hanya dapat dilihat Anda dan Admin SewaKlikAja untuk verifikasi toko.
                          </p>
                        </div>
                        <select
                          value={idCardType}
                          onChange={(e) => setIdCardType(e.target.value as IdCardType)}
                          aria-label="Jenis identitas pemilik"
                          className="min-h-[36px] px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-lg shrink-0"
                        >
                          {ID_CARD_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                        {idCardImage ? (
                          <div className="space-y-2">
                            <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={idCardImage}
                                alt={`Pratinjau ${idCardType} pemilik`}
                                className="w-full max-h-48 object-contain bg-slate-50"
                              />
                              {idCardSizeKB !== null && (
                                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-[10px] font-medium text-white tabular-nums">
                                  {idCardSizeKB} KB
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setIdCardImage('');
                                  setIdCardSizeKB(null);
                                }}
                                aria-label="Hapus foto identitas"
                                className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[11px] font-medium text-teal-800 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Foto {idCardType} siap dikirim bersama pendaftaran.
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-600 text-center py-3">
                            {uploadingId
                              ? 'Mengompres foto identitas...'
                              : `Ambil foto atau pilih dari galeri untuk ${idCardType} asli pemilik usaha.`}
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <label
                            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-white border border-teal-700 rounded-lg hover:bg-teal-50 cursor-pointer ${
                              uploadingId ? 'opacity-60 pointer-events-none' : ''
                            }`}
                          >
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>Ambil Foto</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handlePickIdCard(f);
                              }}
                            />
                          </label>
                          <label
                            className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer ${
                              uploadingId ? 'opacity-60 pointer-events-none' : ''
                            }`}
                          >
                            <Upload className="w-4 h-4 shrink-0" />
                            <span>Pilih Galeri</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handlePickIdCard(f);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Mandatory Partner Terms Checkbox + Modal Trigger */}
                    <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={termsAccepted}
                          onChange={(e) => setTermsAccepted(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-teal-700 rounded border-slate-300 shrink-0"
                        />
                        <span className="text-xs text-slate-700 leading-relaxed">
                          Saya telah membaca dan menyetujui{' '}
                          <strong className="text-slate-900">Syarat &amp; Kebijakan Mitra SewaKlikAja</strong>{' '}
                          <span className="text-slate-500">(Versi {PARTNER_TERMS_VERSION})</span>, termasuk ketentuan komisi, legalitas &amp; STNK kendaraan, larangan barang ilegal, sengketa, dan sanksi penangguhan.
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowTermsModal(true)}
                        className="ml-6 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>Baca Selengkapnya</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {selectedRole === 'partner' && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                  Setelah dikirim, pendaftaran &amp; foto {idCardType} Anda akan diverifikasi oleh Admin SewaKlikAja terlebih dahulu sebelum toko dapat menayangkan barang. Waktu dan versi persetujuan kebijakan dicatat sebagai bukti resmi.
                </p>
              )}

              {(errorMsg || (user && displayedError)) && (
                <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {errorMsg || displayedError}
                </p>
              )}
            </form>
          )}
        </div>

        {!isRoleConflict && !isAlreadyMatchingRole && authMode === 'signup' && (
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-t border-slate-200 bg-white flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 shrink-0">
            {allowClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Nanti Saja
              </button>
            )}
            {!user ? (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleLogin()}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                    <GoogleGlyph className="w-3.5 h-3.5" />
                  </span>
                )}
                <span>Lanjut dengan Gmail &amp; Daftar {roleLabel}</span>
              </button>
            ) : (
              <button
                type="submit"
                form="role-onboarding-form"
                disabled={submitting}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {selectedRole === 'partner'
                    ? 'Kirim Pendaftaran Mitra'
                    : canActivateCustomerOnPartnerAccount
                      ? 'Aktifkan Akun Penyewa'
                      : 'Simpan Profil Penyewa'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {showTermsModal && (
        <PartnerTermsModal
          platformFeeRate={platformFeeRate}
          showAcceptButton
          alreadyAccepted={termsAccepted}
          onAccept={() => setTermsAccepted(true)}
          onClose={() => setShowTermsModal(false)}
        />
      )}
    </div>
  );
};
