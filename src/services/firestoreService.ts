import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  DEFAULT_DRIVERS,
  DEFAULT_FLEET_CATALOG,
  INITIAL_EXPENSE_SEED,
  MANADO_DEFAULT_ROUTE,
  resolveManadoLandmark,
} from '../data/fleetData';
import {
  Booking,
  BookingStatus,
  DriverLocation,
  DriverTrackStatus,
  Expense,
  PaymentMethod,
  UserProfile,
  Vehicle,
  VehicleStatus,
  WhatsappLog,
  WhatsappMessageType,
} from '../types';
import { generateBookingCode, sanitizeId } from '../utils/format';
import { buildWhatsappMessage } from '../utils/whatsapp';

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
}): Promise<UserProfile | null> {
  if (!user.email) return null;
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const isAdminEmail =
    user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDocs(
      query(collection(db, 'users'), where('uid', '==', uid), limit(1))
    ).catch(() => null);

    if (!snap || snap.empty) {
      const profile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
        uid,
        displayName: (user.displayName || user.email.split('@')[0]).slice(0, 100),
        email: user.email.slice(0, 150),
        phone: '',
        city: 'Jakarta',
        role: isAdminEmail ? 'admin' : 'customer',
      };
      await setDoc(ref, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return profile;
    }

    return snap.docs[0].data() as UserProfile;
  } catch (error) {
    // Profile fetch/create failure should not block catalog browsing
    console.warn(`Unable to sync profile at ${path}:`, error);
    return null;
  }
}

export async function fetchPublicVehicles(): Promise<Vehicle[]> {
  try {
    const q = query(collection(db, 'vehicles'), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_FLEET_CATALOG;
    return snap.docs.map((d) => ({
      ...(d.data() as Vehicle),
      id: d.id,
    }));
  } catch (error) {
    console.warn('Fallback to local catalog view while vehicles collection is unavailable:', error);
    return DEFAULT_FLEET_CATALOG;
  }
}

export async function seedInitialFleetAndExpenses(adminUid: string): Promise<{
  seededVehicles: number;
  seededExpenses: number;
}> {
  let seededVehicles = 0;
  let seededExpenses = 0;
  try {
    const existingVehicles = await getDocs(query(collection(db, 'vehicles'), limit(50)));
    const existingVehIds = new Set(existingVehicles.docs.map((d) => d.id));
    const batch = writeBatch(db);

    for (const v of DEFAULT_FLEET_CATALOG) {
      if (!existingVehIds.has(v.id)) {
        const ref = doc(db, 'vehicles', v.id);
        batch.set(ref, {
          ...v,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        seededVehicles++;
      }
    }

    const existingExpenses = await getDocs(query(collection(db, 'expenses'), limit(50)));
    const existingExpIds = new Set(existingExpenses.docs.map((d) => d.id));

    for (const e of INITIAL_EXPENSE_SEED) {
      if (!existingExpIds.has(e.id)) {
        const ref = doc(db, 'expenses', e.id);
        batch.set(ref, {
          ...e,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
        });
        seededExpenses++;
      }
    }

    if (seededVehicles > 0 || seededExpenses > 0) {
      await batch.commit();
    }
    return { seededVehicles, seededExpenses };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'vehicles/expenses seed');
  }
}

export async function upsertVehicle(
  vehicle: Omit<Vehicle, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(vehicle.id);
  const path = `vehicles/${id}`;
  try {
    const ref = doc(db, 'vehicles', id);
    if (isNew) {
      const cleanImageUrls = (vehicle.imageUrls || [])
        .map((u) => u.trim().slice(0, 200000))
        .filter(Boolean)
        .slice(0, 4);
      const primaryImage = (cleanImageUrls[0] || vehicle.imageUrl || '').trim().slice(0, 200000);
      await setDoc(ref, {
        ...vehicle,
        id,
        name: vehicle.name.trim().slice(0, 80),
        brand: vehicle.brand.trim().slice(0, 40),
        plateNumber: vehicle.plateNumber.trim().toUpperCase().slice(0, 20),
        imageUrl: primaryImage,
        ...(cleanImageUrls.length > 0 ? { imageUrls: cleanImageUrls } : {}),
        description: vehicle.description.trim().slice(0, 400),
        ...(vehicle.locationLabel?.trim()
          ? { locationLabel: vehicle.locationLabel.trim().slice(0, 200) }
          : {}),
        ...(typeof vehicle.locationLat === 'number' && Number.isFinite(vehicle.locationLat)
          ? { locationLat: vehicle.locationLat }
          : {}),
        ...(vehicle.locationLng !== undefined && Number.isFinite(vehicle.locationLng)
          ? { locationLng: vehicle.locationLng }
          : {}),
        ...(vehicle.condition ? { condition: vehicle.condition } : {}),
        ...(typeof vehicle.stock === 'number' && Number.isFinite(vehicle.stock)
          ? { stock: Math.max(0, Math.min(999, Math.round(vehicle.stock))) }
          : {}),
        ...(typeof vehicle.deposit === 'number' && Number.isFinite(vehicle.deposit)
          ? { deposit: Math.max(0, Math.min(100000000, Math.round(vehicle.deposit))) }
          : {}),
        ...(vehicle.ownerName?.trim()
          ? { ownerName: vehicle.ownerName.trim().slice(0, 80) }
          : {}),
        features: vehicle.features.slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const cleanImageUrls = (vehicle.imageUrls || [])
        .map((u) => u.trim().slice(0, 200000))
        .filter(Boolean)
        .slice(0, 4);
      await updateDoc(ref, {
        name: vehicle.name.trim().slice(0, 80),
        brand: vehicle.brand.trim().slice(0, 40),
        category: vehicle.category,
        city: vehicle.city,
        transmission: vehicle.transmission,
        seats: vehicle.seats,
        luggage: vehicle.luggage,
        fuel: vehicle.fuel,
        year: vehicle.year,
        plateNumber: vehicle.plateNumber.trim().toUpperCase().slice(0, 20),
        dailyRate: vehicle.dailyRate,
        driverFeePerDay: vehicle.driverFeePerDay,
        status: vehicle.status,
        imageUrl: (cleanImageUrls[0] || vehicle.imageUrl).slice(0, 200000),
        ...(cleanImageUrls.length > 0 ? { imageUrls: cleanImageUrls } : {}),
        description: vehicle.description.trim().slice(0, 400),
        ...(vehicle.locationLabel?.trim()
          ? { locationLabel: vehicle.locationLabel.trim().slice(0, 200) }
          : {}),
        ...(typeof vehicle.locationLat === 'number' && Number.isFinite(vehicle.locationLat)
          ? { locationLat: vehicle.locationLat }
          : {}),
        ...(typeof vehicle.locationLng === 'number' && Number.isFinite(vehicle.locationLng)
          ? { locationLng: vehicle.locationLng }
          : {}),
        ...(vehicle.condition ? { condition: vehicle.condition } : {}),
        ...(typeof vehicle.stock === 'number' && Number.isFinite(vehicle.stock)
          ? { stock: Math.max(0, Math.min(999, Math.round(vehicle.stock))) }
          : {}),
        ...(typeof vehicle.deposit === 'number' && Number.isFinite(vehicle.deposit)
          ? { deposit: Math.max(0, Math.min(100000000, Math.round(vehicle.deposit))) }
          : {}),
        ...(vehicle.ownerName?.trim()
          ? { ownerName: vehicle.ownerName.trim().slice(0, 80) }
          : {}),
        features: vehicle.features.slice(0, 10),
        rating: vehicle.rating,
        totalTrips: vehicle.totalTrips,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

function buildVehicleCreatePayload(
  id: string,
  vehicle: Omit<Vehicle, 'createdAt' | 'updatedAt'>,
  overrides?: Partial<Pick<Vehicle, 'dailyRate' | 'driverFeePerDay' | 'status'>>
) {
  const cleanImageUrls = (vehicle.imageUrls || [])
    .map((u) => u.trim().slice(0, 200000))
    .filter(Boolean)
    .slice(0, 4);
  return {
    id,
    name: vehicle.name.trim().slice(0, 80),
    brand: vehicle.brand.trim().slice(0, 40),
    category: vehicle.category,
    city: vehicle.city,
    transmission: vehicle.transmission,
    seats: Math.max(1, Math.min(16, Math.round(vehicle.seats))),
    luggage: Math.max(0, Math.min(20, Math.round(vehicle.luggage))),
    fuel: vehicle.fuel,
    year: vehicle.year,
    plateNumber: vehicle.plateNumber.trim().toUpperCase().slice(0, 20),
    dailyRate: Math.round(overrides?.dailyRate ?? vehicle.dailyRate),
    driverFeePerDay: Math.round(overrides?.driverFeePerDay ?? vehicle.driverFeePerDay),
    status: overrides?.status ?? vehicle.status,
    imageUrl: (cleanImageUrls[0] || vehicle.imageUrl).slice(0, 200000),
    ...(cleanImageUrls.length > 0 ? { imageUrls: cleanImageUrls } : {}),
    description: vehicle.description.trim().slice(0, 400),
    ...(vehicle.locationLabel?.trim()
      ? { locationLabel: vehicle.locationLabel.trim().slice(0, 200) }
      : {}),
    ...(typeof vehicle.locationLat === 'number' && Number.isFinite(vehicle.locationLat)
      ? { locationLat: vehicle.locationLat }
      : {}),
    ...(typeof vehicle.locationLng === 'number' && Number.isFinite(vehicle.locationLng)
      ? { locationLng: vehicle.locationLng }
      : {}),
    ...(vehicle.condition ? { condition: vehicle.condition } : {}),
    ...(typeof vehicle.stock === 'number' && Number.isFinite(vehicle.stock)
      ? { stock: Math.max(0, Math.min(999, Math.round(vehicle.stock))) }
      : {}),
    ...(typeof vehicle.deposit === 'number' && Number.isFinite(vehicle.deposit)
      ? { deposit: Math.max(0, Math.min(100000000, Math.round(vehicle.deposit))) }
      : {}),
    ...(vehicle.ownerName?.trim()
      ? { ownerName: vehicle.ownerName.trim().slice(0, 80) }
      : {}),
    features: vehicle.features.slice(0, 10),
    rating: vehicle.rating,
    totalTrips: Math.max(0, Math.round(vehicle.totalTrips)),
  };
}

export async function setVehicleStatus(
  vehicle: Vehicle,
  status: VehicleStatus
): Promise<void> {
  const id = sanitizeId(vehicle.id);
  const path = `vehicles/${id}`;
  const ref = doc(db, 'vehicles', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...buildVehicleCreatePayload(id, vehicle, { status }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateVehicleRates(
  vehicle: Vehicle,
  dailyRate: number,
  driverFeePerDay: number
): Promise<void> {
  const id = sanitizeId(vehicle.id);
  const path = `vehicles/${id}`;
  const cleanDailyRate = Math.round(dailyRate);
  const cleanDriverFee = Math.round(driverFeePerDay);
  if (cleanDailyRate <= 0 || cleanDailyRate > 100000000) {
    throw new Error('Tarif sewa per hari harus antara Rp 1 dan Rp 100.000.000.');
  }
  if (cleanDriverFee < 0 || cleanDriverFee > 20000000) {
    throw new Error('Biaya antar harus antara Rp 0 dan Rp 20.000.000.');
  }

  const ref = doc(db, 'vehicles', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...buildVehicleCreatePayload(id, vehicle, {
          dailyRate: cleanDailyRate,
          driverFeePerDay: cleanDriverFee,
        }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(ref, {
      dailyRate: cleanDailyRate,
      driverFeePerDay: cleanDriverFee,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeVehicle(vehicleId: string): Promise<void> {
  const path = `vehicles/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateBookingPayload {
  vehicle: Vehicle;
  customerName: string;
  customerPhone: string;
  pickupLocation: string;
  dropoffLocation: string;
  startDate: string;
  endDate: string;
  days: number;
  withDriver: boolean;
  paymentMethod: PaymentMethod;
  insuranceFee: number;
}

const GEOCODE_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

async function tryGeocodeManado(address: string): Promise<{ lat: number; lng: number } | null> {
  const cleaned = address.trim();
  if (!cleaned || !GEOCODE_API_KEY) return null;
  const queryText = /manado|tomohon|bitung|tondano|minahasa|likupang|sulawesi/i.test(cleaned)
    ? `${cleaned}, Indonesia`
    : `${cleaned}, Manado, Sulawesi Utara, Indonesia`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
      queryText
    )}&region=id&key=${encodeURIComponent(GEOCODE_API_KEY)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status?: string;
      results?: { geometry?: { location?: { lat: number; lng: number } } }[];
    };
    if (data.status === 'OK' && data.results?.[0]?.geometry?.location) {
      const loc = data.results[0].geometry.location;
      if (Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
        return { lat: loc.lat, lng: loc.lng };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function createBookingWithTrackingAndWA(
  payload: CreateBookingPayload
): Promise<{ booking: Booking; driverLocation: DriverLocation; whatsappLog: WhatsappLog }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu untuk menyelesaikan pesanan.');
  }

  const bookingCode = generateBookingCode();
  const bookingId = sanitizeId(`bk-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
  const waLogId = sanitizeId(`wa-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
  const driverPick = DEFAULT_DRIVERS[Math.floor(Math.random() * DEFAULT_DRIVERS.length)];

  const basePrice = Math.round(payload.vehicle.dailyRate * payload.days);
  const driverFee = payload.withDriver
    ? Math.round(payload.vehicle.driverFeePerDay * payload.days)
    : 0;
  const insuranceFee = Math.round(payload.insuranceFee);
  const totalAmount = basePrice + driverFee + insuranceFee;

  const paymentRef = `PAY-${bookingCode.replace('LJR-', '')}-${String(Date.now()).slice(-4)}`;

  const booking: Booking = {
    id: bookingId,
    bookingCode,
    customerId: user.uid,
    customerName: payload.customerName.trim().slice(0, 100),
    customerEmail: user.email.slice(0, 150),
    customerPhone: payload.customerPhone.trim().slice(0, 24),
    vehicleId: payload.vehicle.id,
    vehicleName: payload.vehicle.name.slice(0, 80),
    vehiclePlate: payload.vehicle.plateNumber.slice(0, 20),
    vehicleImage: payload.vehicle.imageUrl.startsWith('data:')
      ? ''
      : payload.vehicle.imageUrl.slice(0, 500),
    city: payload.vehicle.city,
    pickupLocation: payload.pickupLocation.trim().slice(0, 200),
    dropoffLocation: payload.dropoffLocation.trim().slice(0, 200),
    startDate: payload.startDate,
    endDate: payload.endDate,
    days: payload.days,
    withDriver: payload.withDriver,
    driverName: payload.withDriver ? driverPick.name : 'Ambil Sendiri',
    driverPhone: payload.withDriver ? driverPick.phone : '-',
    basePrice,
    driverFee,
    insuranceFee,
    totalAmount,
    paymentMethod: payload.paymentMethod,
    paymentStatus: 'paid',
    paymentRef,
    status: 'confirmed',
  };

  const pickupCoords =
    (await tryGeocodeManado(payload.pickupLocation)) ||
    resolveManadoLandmark(payload.pickupLocation) ||
    MANADO_DEFAULT_ROUTE.pickup;
  const destCoords =
    (await tryGeocodeManado(payload.dropoffLocation)) ||
    resolveManadoLandmark(payload.dropoffLocation) ||
    MANADO_DEFAULT_ROUTE.dest;

  const driverLocation: DriverLocation = {
    bookingId,
    bookingCode,
    customerId: user.uid,
    driverName: booking.driverName,
    driverPhone: booking.driverPhone,
    vehicleName: booking.vehicleName,
    vehiclePlate: booking.vehiclePlate,
    status: 'menuju_lokasi',
    lat: pickupCoords.lat,
    lng: pickupCoords.lng,
    pickupLat: pickupCoords.lat,
    pickupLng: pickupCoords.lng,
    destLat: destCoords.lat,
    destLng: destCoords.lng,
    heading: 315,
    speedKmh: 38,
    etaMinutes: 18,
    stepIndex: 0,
  };

  const messageBody = buildWhatsappMessage(booking, 'booking_confirmed').slice(0, 1200);
  const whatsappLog: WhatsappLog = {
    id: waLogId,
    bookingId,
    bookingCode,
    customerId: user.uid,
    recipientName: booking.customerName,
    recipientPhone: booking.customerPhone,
    messageType: 'booking_confirmed',
    messageBody,
    deliveryStatus: 'sent',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', bookingId), {
      ...booking,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'driver_locations', bookingId), {
      ...driverLocation,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'whatsapp_logs', waLogId), {
      ...whatsappLog,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return { booking, driverLocation, whatsappLog };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }
}

export async function cancelCustomerBooking(bookingId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function adminUpdateBookingAndNotify(
  booking: Booking,
  newStatus: BookingStatus,
  driverName?: string,
  driverPhone?: string
): Promise<void> {
  try {
    const nextDriverName = (driverName ?? booking.driverName).slice(0, 80);
    const nextDriverPhone = (driverPhone ?? booking.driverPhone).slice(0, 24);
    const batch = writeBatch(db);

    batch.update(doc(db, 'bookings', booking.id), {
      status: newStatus,
      driverName: nextDriverName,
      driverPhone: nextDriverPhone,
      updatedAt: serverTimestamp(),
    });

    const msgType: WhatsappMessageType =
      newStatus === 'en_route'
        ? 'driver_arriving'
        : newStatus === 'completed'
          ? 'trip_completed'
          : 'driver_assigned';

    const waLogId = sanitizeId(`wa-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
    const messageBody = buildWhatsappMessage(
      {
        ...booking,
        driverName: nextDriverName,
        driverPhone: nextDriverPhone,
      },
      msgType
    ).slice(0, 1200);

    batch.set(doc(db, 'whatsapp_logs', waLogId), {
      id: waLogId,
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      customerId: booking.customerId,
      recipientName: booking.customerName,
      recipientPhone: booking.customerPhone,
      messageType: msgType,
      messageBody,
      deliveryStatus: 'sent',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${booking.id}`);
  }
}

export async function adminAdvanceDriverStep(
  loc: DriverLocation
): Promise<void> {
  const maxStep = 5;
  const nextStep = Math.min(loc.stepIndex + 1, maxStep);
  const t = nextStep / maxStep;
  const nextLat = loc.pickupLat + (loc.destLat - loc.pickupLat) * t;
  const nextLng = loc.pickupLng + (loc.destLng - loc.pickupLng) * t;

  const status: DriverTrackStatus =
    nextStep === 0
      ? 'menuju_lokasi'
      : nextStep === 1
        ? 'tiba'
        : nextStep < maxStep
          ? 'dalam_perjalanan'
          : 'selesai';

  const etaMinutes = Math.max(0, (maxStep - nextStep) * 6);
  const speedKmh = nextStep === maxStep ? 0 : 42;

  try {
    await updateDoc(doc(db, 'driver_locations', loc.bookingId), {
      lat: nextLat,
      lng: nextLng,
      stepIndex: nextStep,
      status,
      etaMinutes,
      speedKmh,
      heading: 310,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `driver_locations/${loc.bookingId}`);
  }
}

export async function fetchExpensesForAdmin(): Promise<Expense[]> {
  try {
    const q = query(collection(db, 'expenses'), orderBy('date', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as Expense),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'expenses');
  }
}

export async function addExpense(
  expense: Omit<Expense, 'id' | 'createdBy' | 'createdAt'>
): Promise<Expense> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Akses admin diperlukan.');
  const id = sanitizeId(`exp-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
  try {
    const payload = {
      ...expense,
      id,
      title: expense.title.trim().slice(0, 100),
      notes: expense.notes.trim().slice(0, 300),
      createdBy: uid,
    };
    await setDoc(doc(db, 'expenses', id), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function deleteExpense(expenseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `expenses/${expenseId}`);
  }
}
