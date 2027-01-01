import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import {
  BookedSlot,
  Booking,
  DEFAULT_PLATFORM_FEE_RATE,
  DriverLocation,
  Expense,
  hasCustomerAccess,
  PartnerStore,
  Review,
  UserProfile,
  Vehicle,
  WhatsappLog,
} from './types';
import { DEFAULT_FLEET_CATALOG } from './data/fleetData';
import { getTodayISO } from './utils/format';
import {
  ensureUserProfile,
  fetchBookedSlots,
  fetchExpensesForAdmin,
  fetchPlatformSettings,
  fetchPublicPartners,
  fetchPublicReviews,
  fetchPublicVehicles,
  fetchUserFavorites,
  toggleFavorite,
} from './services/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppView, Header } from './components/Header';
import { FleetView } from './components/FleetView';
import { BookingModal } from './components/BookingModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { RoleOnboardingModal } from './components/RoleOnboardingModal';
import { TrackingView } from './components/TrackingView';
import { OrdersView } from './components/OrdersView';
import { PartnerConsoleView } from './components/PartnerConsoleView';
import { AdminView } from './components/AdminView';
import { PartnerTermsModal } from './components/PartnerTermsModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  ADMIN_WHATSAPP_DISPLAY,
  ADMIN_WHATSAPP_NUMBER,
  buildWhatsappUrl,
} from './utils/whatsapp';

function MainApp() {
  const [activeView, setActiveView] = useState<AppView>('fleet');
  const [mapsQuotaHit, setMapsQuotaHit] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileResolved, setProfileResolved] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showFooterTerms, setShowFooterTerms] = useState(false);
  const [roleModalMode, setRoleModalMode] = useState<'login' | 'signup'>('login');
  const [roleModalInitial, setRoleModalInitial] = useState<'customer' | 'partner'>('customer');
  const intendedRoleRef = useRef<'customer' | 'partner' | null>(null);
  const authModeRef = useRef<'login' | 'signup'>('login');

  const [vehicles, setVehicles] = useState<Vehicle[]>(DEFAULT_FLEET_CATALOG);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);
  const [partners, setPartners] = useState<PartnerStore[]>([]);
  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [platformFeeRate, setPlatformFeeRate] = useState(DEFAULT_PLATFORM_FEE_RATE);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [customerBookings, setCustomerBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [customerBookingsLoading, setCustomerBookingsLoading] = useState(false);
  const [driverLocations, setDriverLocations] = useState<Record<string, DriverLocation>>({});
  const [whatsappLogs, setWhatsappLogs] = useState<WhatsappLog[]>([]);
  const [customerWhatsappLogs, setCustomerWhatsappLogs] = useState<WhatsappLog[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [startDate, setStartDate] = useState(getTodayISO(0));
  const [endDate, setEndDate] = useState(getTodayISO(2));
  const [withDriverDefault, setWithDriverDefault] = useState(true);

  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
  const [bookingVehicle, setBookingVehicle] = useState<Vehicle | null>(null);
  const [bookingQuantity, setBookingQuantity] = useState(1);
  const [selectedTrackingBookingId, setSelectedTrackingBookingId] = useState<string | null>(null);

  const isAdmin =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  const currentPartnerStore = useMemo(() => {
    if (!user?.uid) return null;
    return partners.find((p) => p.uid === user.uid) || null;
  }, [partners, user?.uid]);

  // Listen for Google Maps Demo Key quota events
  useEffect(() => {
    const onQuota = () => setMapsQuotaHit(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Test Firestore connectivity once on boot, handle redirect auth & observe auth
  useEffect(() => {
    void testConnection();

    // Restore intended role if returning from signInWithRedirect
    try {
      const savedRole = sessionStorage.getItem('sewaklikaja_intended_role');
      const savedMode = sessionStorage.getItem('sewaklikaja_auth_mode');
      if (savedRole === 'customer' || savedRole === 'partner') {
        intendedRoleRef.current = savedRole;
        setRoleModalInitial(savedRole);
        sessionStorage.removeItem('sewaklikaja_intended_role');
      }
      if (savedMode === 'login' || savedMode === 'signup') {
        authModeRef.current = savedMode;
        setRoleModalMode(savedMode);
        sessionStorage.removeItem('sewaklikaja_auth_mode');
      }
    } catch {
      // sessionStorage may be unavailable in restricted contexts
    }

    void getRedirectResult(auth).catch((err) => {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/unauthorized-domain') {
        setAuthError(`Domain aplikasi ini belum diizinkan di Firebase Authentication (${code}).`);
      } else if (code) {
        setAuthError(`Login Gmail gagal (${code}). Silakan coba lagi.`);
      }
    });

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setProfileResolved(false);
        const profile = await ensureUserProfile(nextUser);
        setUserProfile(profile);
        setProfileResolved(true);
        const isNextAdmin =
          Boolean(nextUser.emailVerified) &&
          nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
        const intended = intendedRoleRef.current;
        const mode = authModeRef.current;
        if (isNextAdmin) {
          intendedRoleRef.current = null;
          if (mode === 'signup') {
            // Keep modal open so admin clearly sees notice + button to switch to another Gmail
            setShowRoleModal(true);
          } else {
            setShowRoleModal(false);
            if (intended) setActiveView('admin');
          }
        } else if (!profile) {
          setRoleModalMode('signup');
          authModeRef.current = 'signup';
          if (intended) setRoleModalInitial(intended);
          setShowRoleModal(true);
        } else if (intended) {
          intendedRoleRef.current = null;
          if (
            (intended === 'partner' && profile.role === 'partner') ||
            (intended === 'customer' && hasCustomerAccess(profile))
          ) {
            setShowRoleModal(false);
            setActiveView(intended === 'partner' ? 'partner' : 'orders');
          } else {
            // Keep modal open so user sees role separation warning or partner-to-customer activation form
            setRoleModalInitial(intended);
            setShowRoleModal(true);
          }
        }
      } else {
        setUserProfile(null);
        setProfileResolved(true);
        setFavoriteIds(new Set());
      }
    });
    return unsub;
  }, []);

  const refreshVehicles = useCallback(async () => {
    setVehiclesLoading(true);
    try {
      const list = await fetchPublicVehicles();
      setVehicles(list);
    } finally {
      setVehiclesLoading(false);
    }
  }, []);

  const refreshPartners = useCallback(async () => {
    const list = await fetchPublicPartners();
    setPartners(list);
  }, []);

  const refreshSlots = useCallback(async () => {
    const list = await fetchBookedSlots();
    setBookedSlots(list);
  }, []);

  const refreshReviews = useCallback(async () => {
    const list = await fetchPublicReviews();
    setReviews(list);
  }, []);

  const refreshExpenses = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const list = await fetchExpensesForAdmin();
      setExpenses(list);
    } catch {
      // Handled by structured logger
    }
  }, [isAdmin]);

  useEffect(() => {
    void refreshVehicles();
    void refreshPartners();
    void refreshSlots();
    void refreshReviews();
    void fetchPlatformSettings().then((s) => setPlatformFeeRate(s.platformFeeRate));
  }, [refreshVehicles, refreshPartners, refreshSlots, refreshReviews]);

  // Load user favorites
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || !user?.emailVerified) {
      setFavoriteIds(new Set());
      return;
    }
    void fetchUserFavorites(uid).then((list) => {
      setFavoriteIds(new Set(list.map((f) => f.vehicleId)));
    });
  }, [uid, user?.emailVerified]);

  // Real-time listeners gated on auth readiness, profile resolution, and role
  useEffect(() => {
    if (!authReady || !profileResolved || !uid || !user?.emailVerified) {
      setBookings([]);
      setCustomerBookings([]);
      setDriverLocations({});
      setWhatsappLogs([]);
      setCustomerWhatsappLogs([]);
      setExpenses([]);
      return;
    }

    const isPartner = userProfile?.role === 'partner';
    const isDualCustomer = isPartner && hasCustomerAccess(userProfile);

    setBookingsLoading(true);
    const bookingsQuery = isAdmin
      ? query(collection(db, 'bookings'), limit(100))
      : isPartner
        ? query(collection(db, 'bookings'), where('partnerId', '==', uid), limit(100))
        : query(collection(db, 'bookings'), where('customerId', '==', uid), limit(50));

    const unsubBookings = onSnapshot(
      bookingsQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ ...(d.data() as Booking), id: d.id }))
          .sort((a, b) => (b.id > a.id ? 1 : -1));
        setBookings(rows);
        setBookingsLoading(false);
      },
      (error) => {
        setBookingsLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'bookings');
      }
    );

    let unsubCustomerBookings: (() => void) | undefined;
    let unsubCustomerWa: (() => void) | undefined;
    if (isDualCustomer) {
      setCustomerBookingsLoading(true);
      const custBookingsQuery = query(
        collection(db, 'bookings'),
        where('customerId', '==', uid),
        limit(50)
      );
      unsubCustomerBookings = onSnapshot(
        custBookingsQuery,
        (snap) => {
          const rows = snap.docs
            .map((d) => ({ ...(d.data() as Booking), id: d.id }))
            .sort((a, b) => (b.id > a.id ? 1 : -1));
          setCustomerBookings(rows);
          setCustomerBookingsLoading(false);
        },
        (error) => {
          setCustomerBookingsLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'bookings');
        }
      );

      const custWaQuery = query(
        collection(db, 'whatsapp_logs'),
        where('customerId', '==', uid),
        limit(50)
      );
      unsubCustomerWa = onSnapshot(
        custWaQuery,
        (snap) => {
          const rows = snap.docs
            .map((d) => ({ ...(d.data() as WhatsappLog), id: d.id }))
            .sort((a, b) => (b.id > a.id ? 1 : -1));
          setCustomerWhatsappLogs(rows);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'whatsapp_logs');
        }
      );
    } else {
      setCustomerBookings([]);
      setCustomerWhatsappLogs([]);
      setCustomerBookingsLoading(false);
    }

    let unsubLocations: (() => void) | undefined;
    if (isAdmin) {
      const locQuery = query(collection(db, 'driver_locations'), limit(100));
      unsubLocations = onSnapshot(
        locQuery,
        (snap) => {
          const next: Record<string, DriverLocation> = {};
          snap.docs.forEach((d) => {
            next[d.id] = { ...(d.data() as DriverLocation), bookingId: d.id };
          });
          setDriverLocations(next);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'driver_locations');
        }
      );
    } else {
      setDriverLocations({});
    }

    const waQuery = isAdmin
      ? query(collection(db, 'whatsapp_logs'), limit(100))
      : isPartner
        ? query(collection(db, 'whatsapp_logs'), where('partnerId', '==', uid), limit(100))
        : query(collection(db, 'whatsapp_logs'), where('customerId', '==', uid), limit(50));

    const unsubWa = onSnapshot(
      waQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ ...(d.data() as WhatsappLog), id: d.id }))
          .sort((a, b) => (b.id > a.id ? 1 : -1));
        setWhatsappLogs(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'whatsapp_logs');
      }
    );

    if (isAdmin) {
      void refreshExpenses();
    }

    return () => {
      unsubBookings();
      unsubCustomerBookings?.();
      unsubCustomerWa?.();
      unsubLocations?.();
      unsubWa();
    };
  }, [
    authReady,
    profileResolved,
    uid,
    user?.emailVerified,
    userProfile?.role,
    userProfile?.isCustomer,
    isAdmin,
    refreshExpenses,
  ]);

  useEffect(() => {
    if (authReady && !isAdmin && activeView === 'tracking') {
      setActiveView('fleet');
    }
  }, [authReady, isAdmin, activeView]);

  const handleSignIn = async (selectedRole?: 'customer' | 'partner'): Promise<boolean> => {
    setAuthError('');
    if (selectedRole) {
      intendedRoleRef.current = selectedRole;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      intendedRoleRef.current = null;
      if (code === 'auth/popup-blocked') {
        setAuthError('Popup login Gmail diblokir browser. Izinkan popup atau klik "Gunakan Mode Halaman Penuh" di bawah.');
      } else if (
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        setAuthError('Browser ini tidak mendukung popup login. Klik "Gunakan Mode Halaman Penuh" di bawah.');
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthError('Jendela login Gmail ditutup sebelum selesai. Silakan coba lagi atau gunakan Mode Halaman Penuh.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('Domain aplikasi ini belum diizinkan di Firebase Authentication (auth/unauthorized-domain).');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Koneksi internet bermasalah. Periksa jaringan lalu coba lagi.');
      } else {
        setAuthError(`Login Gmail gagal${code ? ` (${code})` : ''}. Silakan coba lagi atau gunakan Mode Halaman Penuh.`);
      }
      return false;
    }
  };

  const handleSignInWithRedirect = async (selectedRole?: 'customer' | 'partner'): Promise<void> => {
    setAuthError('');
    if (selectedRole) {
      intendedRoleRef.current = selectedRole;
      try {
        sessionStorage.setItem('sewaklikaja_intended_role', selectedRole);
        sessionStorage.setItem('sewaklikaja_auth_mode', authModeRef.current);
      } catch {
        // ignore storage errors
      }
    }
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setAuthError(`Gagal mengalihkan ke halaman Gmail${code ? ` (${code})` : ''}.`);
    }
  };

  const handleOpenAuthModal = (mode: 'login' | 'signup', role: 'customer' | 'partner') => {
    setAuthError('');
    authModeRef.current = mode;
    setRoleModalMode(mode);
    setRoleModalInitial(role);
    setShowRoleModal(true);
  };

  const handleSignOut = async () => {
    intendedRoleRef.current = null;
    await signOut(auth);
    setActiveView('fleet');
  };

  const handleOpenPartnerSignup = () => {
    handleOpenAuthModal('signup', 'partner');
  };

  const handleToggleFavorite = async (vehicleId: string) => {
    if (!user || !user.emailVerified) {
      const ok = await handleSignIn();
      if (!ok) return;
      return;
    }
    const currentlyFav = favoriteIds.has(vehicleId);
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (currentlyFav) next.delete(vehicleId);
      else next.add(vehicleId);
      return next;
    });
    try {
      await toggleFavorite(user.uid, vehicleId, currentlyFav);
    } catch {
      // revert on failure
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (currentlyFav) next.add(vehicleId);
        else next.delete(vehicleId);
        return next;
      });
    }
  };

  const handleTrackBooking = (booking: Booking) => {
    setSelectedTrackingBookingId(booking.id);
    setBookingVehicle(null);
    setActiveView('tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const anyModalOpen = Boolean(bookingVehicle || detailVehicle || showRoleModal || showFooterTerms);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {mapsQuotaHit && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeView={activeView}
        onNavigate={(view) => {
          if (view === 'tracking' && !isAdmin) return;
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        user={user}
        userProfile={userProfile}
        isAdmin={isAdmin}
        authLoading={!authReady}
        onOpenAuthModal={handleOpenAuthModal}
        onQuickGmailLogin={(role) => void handleSignIn(role)}
        onSignOut={() => void handleSignOut()}
        onOpenPartnerSignup={handleOpenPartnerSignup}
      />

      {authError && !showRoleModal && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-3">
          <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {authError}
          </p>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'fleet' && (
          <FleetView
            vehicles={vehicles}
            bookedSlots={bookedSlots}
            reviews={reviews}
            favoriteIds={favoriteIds}
            loading={vehiclesLoading}
            startDate={startDate}
            endDate={endDate}
            onStartDateChange={(val) => {
              setStartDate(val);
              if (endDate < val) setEndDate(val);
            }}
            onEndDateChange={setEndDate}
            withDriverDefault={withDriverDefault}
            onWithDriverChange={setWithDriverDefault}
            onBookVehicle={(v) => {
              setBookingQuantity(1);
              setBookingVehicle(v);
            }}
            onViewDetail={(v) => setDetailVehicle(v)}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onOpenPartnerSignup={handleOpenPartnerSignup}
            isAdmin={isAdmin}
            onGoToTracking={() => {
              if (!isAdmin) return;
              setActiveView('tracking');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'tracking' && (
          <TrackingView
            bookings={bookings}
            driverLocations={driverLocations}
            selectedBookingId={selectedTrackingBookingId}
            onSelectBookingId={setSelectedTrackingBookingId}
            isAdmin={isAdmin}
            userSignedIn={Boolean(user)}
            onSignIn={() => void handleSignIn()}
            onGoToFleet={() => setActiveView('fleet')}
          />
        )}

        {activeView === 'orders' && (
          <OrdersView
            bookings={userProfile?.role === 'partner' ? customerBookings : bookings}
            whatsappLogs={userProfile?.role === 'partner' ? customerWhatsappLogs : whatsappLogs}
            vehicles={vehicles}
            reviews={reviews}
            favoriteIds={favoriteIds}
            userSignedIn={Boolean(user)}
            userProfile={userProfile}
            isAdmin={isAdmin}
            loading={userProfile?.role === 'partner' ? customerBookingsLoading : bookingsLoading}
            onSignIn={() => void handleSignIn()}
            onTrackBooking={handleTrackBooking}
            onGoToFleet={() => setActiveView('fleet')}
            onGoToPartner={() => setActiveView('partner')}
            onOpenCustomerSignup={() => handleOpenAuthModal('signup', 'customer')}
            onBookVehicle={(v) => {
              setBookingQuantity(1);
              setBookingVehicle(v);
            }}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onReviewSubmitted={async () => {
              await Promise.all([refreshReviews(), refreshVehicles()]);
            }}
            onProfileUpdated={(next) => setUserProfile(next)}
            onSlotsChanged={refreshSlots}
          />
        )}

        {activeView === 'partner' && (
          <PartnerConsoleView
            userSignedIn={Boolean(user)}
            userProfile={userProfile}
            partnerStore={currentPartnerStore}
            vehicles={vehicles}
            bookings={bookings}
            bookedSlots={bookedSlots}
            platformFeeRate={platformFeeRate}
            onOpenPartnerSignup={handleOpenPartnerSignup}
            onOpenCustomerSignup={() => handleOpenAuthModal('signup', 'customer')}
            onGoToOrders={() => {
              setActiveView('orders');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRefreshVehicles={refreshVehicles}
            onRefreshSlots={refreshSlots}
            onPartnerUpdated={(next) => {
              setPartners((prev) => {
                const exists = prev.some((p) => p.uid === next.uid);
                return exists
                  ? prev.map((p) => (p.uid === next.uid ? next : p))
                  : [...prev, next];
              });
              if (userProfile) {
                setUserProfile({ ...userProfile, storeName: next.storeName, phone: next.whatsappPhone });
              }
            }}
          />
        )}

        {activeView === 'admin' && (
          <AdminView
            isAdmin={isAdmin}
            userSignedIn={Boolean(user)}
            userEmail={user?.email || null}
            adminUid={user?.uid || null}
            vehicles={vehicles}
            bookings={bookings}
            whatsappLogs={whatsappLogs}
            expenses={expenses}
            partners={partners}
            platformFeeRate={platformFeeRate}
            onSignIn={() => void handleSignIn()}
            onRefreshVehicles={refreshVehicles}
            onRefreshExpenses={refreshExpenses}
            onRefreshPartners={refreshPartners}
            onPlatformFeeUpdated={(rate) => setPlatformFeeRate(rate)}
            onTrackBooking={handleTrackBooking}
            onOpenTracking={() => {
              if (!isAdmin) return;
              setActiveView('tracking');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      <div className="pb-[env(safe-area-inset-bottom)]">
        <PWAInstallButton variant="bottom" />

        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-28 sm:pb-24 md:py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <div className="inline-flex items-center gap-2 font-display font-bold text-sm">
              <img
                src="/logo-mark.png"
                alt="Logo SewaKlikAja"
                className="w-6 h-6 object-contain shrink-0"
              />
              <span>
                <span className="text-slate-900">SewaKlik</span>
                <span className="text-teal-700">Aja</span>
              </span>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4">
              <button
                type="button"
                onClick={() => setShowFooterTerms(true)}
                className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
              >
                Syarat &amp; Kebijakan Mitra
              </button>
              <p>© {new Date().getFullYear()} SewaKlikAja · Manado &amp; Sekitarnya</p>
            </div>
          </div>
        </footer>
      </div>

      <OfflineIndicator />

      {!anyModalOpen && (
        <a
          href={buildWhatsappUrl(
            ADMIN_WHATSAPP_NUMBER,
            'Halo Admin SewaKlikAja, saya ingin bertanya tentang penyewaan alat atau barang.'
          )}
          target="_blank"
          rel="noopener noreferrer"
          title={`Chat Admin WhatsApp (${ADMIN_WHATSAPP_DISPLAY})`}
          aria-label={`Chat Admin via WhatsApp di ${ADMIN_WHATSAPP_DISPLAY}`}
          className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6 z-30 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-700 active:scale-95 transition-all"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span>Chat Admin</span>
        </a>
      )}

      {detailVehicle && (
        <ItemDetailModal
          vehicle={detailVehicle}
          bookedSlots={bookedSlots}
          reviews={reviews}
          isFavorited={favoriteIds.has(detailVehicle.id)}
          startDate={startDate}
          endDate={endDate}
          withDriverDefault={withDriverDefault}
          onChangeDates={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          onProceedToBook={(v, qty) => {
            setDetailVehicle(null);
            setBookingQuantity(qty);
            setBookingVehicle(v);
          }}
          onClose={() => setDetailVehicle(null)}
        />
      )}

      {bookingVehicle && (
        <BookingModal
          vehicle={bookingVehicle}
          partnerStore={
            bookingVehicle.ownerId
              ? partners.find((p) => p.uid === bookingVehicle.ownerId) || null
              : null
          }
          bookedSlots={bookedSlots}
          platformFeeRate={platformFeeRate}
          initialStartDate={startDate}
          initialEndDate={endDate}
          initialQuantity={bookingQuantity}
          initialWithDriver={withDriverDefault}
          defaultName={userProfile?.displayName || user?.displayName || ''}
          defaultPhone={userProfile?.phone || ''}
          defaultAddress={
            userProfile?.customerAddress ||
            (userProfile?.role === 'partner' ? '' : userProfile?.address) ||
            ''
          }
          userSignedIn={Boolean(user)}
          isAdmin={isAdmin}
          onRequireSignIn={handleSignIn}
          onClose={() => {
            setBookingVehicle(null);
            void refreshSlots();
          }}
          onSuccessTrack={handleTrackBooking}
          onViewOrders={() => {
            setBookingVehicle(null);
            void refreshSlots();
            setActiveView(hasCustomerAccess(userProfile) ? 'orders' : 'partner');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {showRoleModal && (
        <RoleOnboardingModal
          user={user}
          existingProfile={userProfile}
          initialMode={roleModalMode}
          initialRole={roleModalInitial}
          allowClose
          authError={authError}
          platformFeeRate={platformFeeRate}
          onRequireSignIn={(role) => handleSignIn(role)}
          onRedirectSignIn={(role) => handleSignInWithRedirect(role)}
          onSignOut={handleSignOut}
          onGoToExistingConsole={(role) => {
            setAuthError('');
            setShowRoleModal(false);
            setActiveView(
              role === 'admin' ? 'admin' : role === 'partner' ? 'partner' : 'orders'
            );
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCompleted={(profile, partner) => {
            intendedRoleRef.current = null;
            setAuthError('');
            setUserProfile(profile);
            if (partner) {
              setPartners((prev) => [...prev.filter((p) => p.uid !== partner.uid), partner]);
              setActiveView('partner');
            } else if (hasCustomerAccess(profile)) {
              setActiveView('orders');
            }
            setShowRoleModal(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onClose={() => {
            intendedRoleRef.current = null;
            setAuthError('');
            setShowRoleModal(false);
          }}
        />
      )}

      {showFooterTerms && (
        <PartnerTermsModal
          platformFeeRate={platformFeeRate}
          onClose={() => setShowFooterTerms(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
