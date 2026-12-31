import React, { useCallback, useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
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
  Booking,
  DriverLocation,
  Expense,
  Vehicle,
  WhatsappLog,
} from './types';
import { DEFAULT_FLEET_CATALOG } from './data/fleetData';
import { getTodayISO } from './utils/format';
import {
  ensureUserProfile,
  fetchExpensesForAdmin,
  fetchPublicVehicles,
} from './services/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppView, Header } from './components/Header';
import { FleetView } from './components/FleetView';
import { BookingModal } from './components/BookingModal';
import { TrackingView } from './components/TrackingView';
import { OrdersView } from './components/OrdersView';
import { AdminView } from './components/AdminView';
import {
  ADMIN_WHATSAPP_DISPLAY,
  ADMIN_WHATSAPP_NUMBER,
  buildWhatsappUrl,
} from './utils/whatsapp';

function MainApp() {
  const [activeView, setActiveView] = useState<AppView>('fleet');
  const [mapsQuotaHit, setMapsQuotaHit] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');

  const [vehicles, setVehicles] = useState<Vehicle[]>(DEFAULT_FLEET_CATALOG);
  const [vehiclesLoading, setVehiclesLoading] = useState(true);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [driverLocations, setDriverLocations] = useState<Record<string, DriverLocation>>({});
  const [whatsappLogs, setWhatsappLogs] = useState<WhatsappLog[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [startDate, setStartDate] = useState(getTodayISO(0));
  const [endDate, setEndDate] = useState(getTodayISO(2));
  const [withDriverDefault, setWithDriverDefault] = useState(true);

  const [bookingVehicle, setBookingVehicle] = useState<Vehicle | null>(null);
  const [selectedTrackingBookingId, setSelectedTrackingBookingId] = useState<string | null>(null);

  const isAdmin =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  // Listen for Google Maps Demo Key quota events
  useEffect(() => {
    const onQuota = () => setMapsQuotaHit(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Test Firestore connectivity once on boot & observe auth
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void ensureUserProfile(nextUser);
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
  }, [refreshVehicles]);

  // Real-time listeners gated on auth readiness and user identity
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid || !user?.emailVerified) {
      setBookings([]);
      setDriverLocations({});
      setWhatsappLogs([]);
      setExpenses([]);
      return;
    }

    setBookingsLoading(true);
    const bookingsQuery = isAdmin
      ? query(collection(db, 'bookings'), limit(100))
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
      unsubLocations?.();
      unsubWa();
    };
  }, [authReady, uid, user?.emailVerified, isAdmin, refreshExpenses]);

  useEffect(() => {
    if (authReady && !isAdmin && activeView === 'tracking') {
      setActiveView('fleet');
    }
  }, [authReady, isAdmin, activeView]);

  const handleSignIn = async (): Promise<boolean> => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch {
      setAuthError('Login Google dibatalkan atau gagal. Silakan coba lagi.');
      return false;
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('fleet');
  };

  const handleTrackBooking = (booking: Booking) => {
    setSelectedTrackingBookingId(booking.id);
    setBookingVehicle(null);
    setActiveView('tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
        authLoading={!authReady}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {authError && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-3">
          <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
            {authError}
          </p>
        </div>
      )}

      <main className="flex-1 pb-16 md:pb-0">
        {activeView === 'fleet' && (
          <FleetView
            vehicles={vehicles}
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
            onBookVehicle={(v) => setBookingVehicle(v)}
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
            bookings={bookings}
            whatsappLogs={whatsappLogs}
            userSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            loading={bookingsLoading}
            onSignIn={() => void handleSignIn()}
            onTrackBooking={handleTrackBooking}
            onGoToFleet={() => setActiveView('fleet')}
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
            onSignIn={() => void handleSignIn()}
            onRefreshVehicles={refreshVehicles}
            onRefreshExpenses={refreshExpenses}
            onTrackBooking={handleTrackBooking}
            onOpenTracking={() => {
              if (!isAdmin) return;
              setActiveView('tracking');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between gap-4 text-xs text-slate-500">
          <p className="font-medium text-slate-700">OtoKlikAja</p>
          <p>© {new Date().getFullYear()} OtoKlikAja · Manado &amp; Sekitarnya</p>
        </div>
      </footer>

      {!bookingVehicle && (
        <a
          href={buildWhatsappUrl(
            ADMIN_WHATSAPP_NUMBER,
            'Halo Admin OtoKlikAja, saya ingin bertanya tentang penyewaan alat atau barang.'
          )}
          target="_blank"
          rel="noopener noreferrer"
          title={`Chat Admin WhatsApp (${ADMIN_WHATSAPP_DISPLAY})`}
          aria-label={`Chat Admin via WhatsApp di ${ADMIN_WHATSAPP_DISPLAY}`}
          className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6 z-30 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-700 active:scale-95 transition-all"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span>Chat Admin</span>
        </a>
      )}

      {bookingVehicle && (
        <BookingModal
          vehicle={bookingVehicle}
          initialStartDate={startDate}
          initialEndDate={endDate}
          initialWithDriver={withDriverDefault}
          defaultName={user?.displayName || ''}
          userSignedIn={Boolean(user)}
          isAdmin={isAdmin}
          onRequireSignIn={handleSignIn}
          onClose={() => setBookingVehicle(null)}
          onSuccessTrack={handleTrackBooking}
          onViewOrders={() => {
            setBookingVehicle(null);
            setActiveView('orders');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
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
