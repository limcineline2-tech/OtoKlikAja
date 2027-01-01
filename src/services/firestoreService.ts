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
  BookedSlot,
  Booking,
  BookingStatus,
  DEFAULT_PLATFORM_FEE_RATE,
  DriverLocation,
  DriverTrackStatus,
  Expense,
  Favorite,
  IdCardType,
  PartnerKtp,
  PartnerStore,
  PartnerStoreStatus,
  PaymentMethod,
  PlatformSettings,
  Review,
  UserProfile,
  Vehicle,
  VehicleStatus,
  WhatsappLog,
  WhatsappMessageType,
} from '../types';
import { PARTNER_TERMS_VERSION } from '../data/partnerTerms';
import { calculateCommission } from '../utils/availability';
import { generateBookingCode, sanitizeId } from '../utils/format';
import { buildWhatsappMessage } from '../utils/whatsapp';

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const safeUid = sanitizeId(uid);
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    console.warn(`Unable to fetch profile users/${safeUid}:`, error);
    return null;
  }
}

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
    const existing = await fetchUserProfile(uid);
    if (existing) return existing;

    // Non-admin users choose their separated role via RoleOnboardingModal
    if (!isAdminEmail) return null;

    const ref = doc(db, 'users', uid);
    const profile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
      uid,
      displayName: (user.displayName || user.email.split('@')[0]).slice(0, 100),
      email: user.email.slice(0, 150),
      phone: '',
      city: 'Jakarta',
      role: 'admin',
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    console.warn(`Unable to sync profile at ${path}:`, error);
    return null;
  }
}

export async function registerCustomerProfile(
  user: { uid: string; email: string | null; displayName: string | null },
  data: { displayName: string; phone: string; address: string }
): Promise<UserProfile> {
  if (!user.email) throw new Error('Email akun Google diperlukan.');
  const uid = sanitizeId(user.uid);
  const isAdminEmail =
    user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const cleanAddress = data.address.trim().slice(0, 200);
  const profile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
    uid,
    displayName: (data.displayName.trim() || user.displayName || user.email.split('@')[0]).slice(0, 100),
    email: user.email.slice(0, 150),
    phone: data.phone.trim().slice(0, 24),
    city: 'Jakarta',
    address: cleanAddress,
    customerAddress: cleanAddress,
    role: isAdminEmail ? 'admin' : 'customer',
    isCustomer: true,
  };
  try {
    await setDoc(doc(db, 'users', uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }
}

export async function activateCustomerRole(
  existingProfile: UserProfile,
  data: { displayName: string; phone: string; address: string }
): Promise<UserProfile> {
  const uid = sanitizeId(existingProfile.uid);
  const cleanName = (data.displayName.trim() || existingProfile.displayName).slice(0, 100);
  const cleanPhone = (data.phone.trim() || existingProfile.phone).slice(0, 24);
  const cleanAddress = data.address.trim().slice(0, 200);
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      phone: cleanPhone,
      customerAddress: cleanAddress,
      isCustomer: true,
      updatedAt: serverTimestamp(),
    });
    return {
      ...existingProfile,
      displayName: cleanName,
      phone: cleanPhone,
      customerAddress: cleanAddress,
      isCustomer: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function registerPartnerStore(
  user: { uid: string; email: string | null; displayName: string | null },
  data: {
    displayName: string;
    storeName: string;
    description: string;
    whatsappPhone: string;
    locationLabel: string;
    locationLat: number;
    locationLng: number;
    idCardType: IdCardType;
    idCardImage: string;
    termsAccepted: boolean;
    termsVersion?: string;
  }
): Promise<{ profile: UserProfile; partner: PartnerStore }> {
  if (!user.email) throw new Error('Email akun Google diperlukan.');
  if (!data.termsAccepted) {
    throw new Error('Anda wajib menyetujui Syarat & Kebijakan Mitra terlebih dahulu.');
  }
  if (!data.idCardImage || !data.idCardImage.startsWith('data:image/')) {
    throw new Error('Foto KTP / identitas pemilik wajib diunggah untuk verifikasi admin.');
  }
  const uid = sanitizeId(user.uid);
  const isAdminEmail =
    user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const cleanStoreName = data.storeName.trim().slice(0, 80);
  const cleanPhone = data.whatsappPhone.trim().slice(0, 24);
  const cleanLabel = data.locationLabel.trim().slice(0, 200);
  const termsVersion = (data.termsVersion || PARTNER_TERMS_VERSION).slice(0, 40);

  const profile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
    uid,
    displayName: (data.displayName.trim() || user.displayName || cleanStoreName).slice(0, 100),
    email: user.email.slice(0, 150),
    phone: cleanPhone,
    city: 'Jakarta',
    address: cleanLabel,
    storeName: cleanStoreName,
    role: isAdminEmail ? 'admin' : 'partner',
    isCustomer: false,
  };

  const partner: Omit<PartnerStore, 'createdAt' | 'updatedAt'> = {
    uid,
    storeName: cleanStoreName,
    description: data.description.trim().slice(0, 300),
    whatsappPhone: cleanPhone,
    locationLabel: cleanLabel,
    locationLat: Number(data.locationLat.toFixed(6)),
    locationLng: Number(data.locationLng.toFixed(6)),
    status: 'pending',
    hasIdCard: true,
    termsAccepted: true,
    termsVersion,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'partners', uid), {
      ...partner,
      termsAcceptedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'partners', uid, 'private', 'ktp'), {
      partnerUid: uid,
      idCardType: data.idCardType,
      idCardImage: data.idCardImage.slice(0, 200000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      profile,
      partner: {
        ...partner,
        termsAcceptedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `partners/${uid}`);
  }
}

export async function resubmitPartnerKtp(
  partnerUid: string,
  data: { idCardType: IdCardType; idCardImage: string }
): Promise<void> {
  if (!data.idCardImage || !data.idCardImage.startsWith('data:image/')) {
    throw new Error('Mohon pilih foto KTP / identitas baru.');
  }
  const safeUid = sanitizeId(partnerUid);
  const ktpRef = doc(db, 'partners', safeUid, 'private', 'ktp');
  try {
    const existingSnap = await getDoc(ktpRef).catch(() => null);
    const batch = writeBatch(db);
    if (existingSnap && existingSnap.exists()) {
      batch.update(ktpRef, {
        idCardType: data.idCardType,
        idCardImage: data.idCardImage.slice(0, 200000),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ktpRef, {
        partnerUid: safeUid,
        idCardType: data.idCardType,
        idCardImage: data.idCardImage.slice(0, 200000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'partners', safeUid), {
      status: 'pending',
      hasIdCard: true,
      rejectionReason: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `partners/${safeUid}/private/ktp`);
  }
}

export async function fetchPartnerKtp(
  partnerUid: string
): Promise<Pick<PartnerKtp, 'idCardImage' | 'idCardType'> | null> {
  const safeUid = sanitizeId(partnerUid);
  try {
    const snap = await getDoc(doc(db, 'partners', safeUid, 'private', 'ktp'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<PartnerKtp>;
    if (!data.idCardImage) return null;
    return {
      idCardImage: data.idCardImage,
      idCardType: data.idCardType || 'KTP',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `partners/${safeUid}/private/ktp`);
  }
}

export async function updateCustomerProfile(
  uid: string,
  data: { displayName: string; phone: string; address: string },
  preserveStoreAddress = false
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const cleanAddress = data.address.trim().slice(0, 200);
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      displayName: data.displayName.trim().slice(0, 100),
      phone: data.phone.trim().slice(0, 24),
      ...(preserveStoreAddress
        ? { customerAddress: cleanAddress }
        : { address: cleanAddress, customerAddress: cleanAddress }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeUid}`);
  }
}

export async function updatePartnerStore(
  uid: string,
  data: {
    storeName: string;
    description: string;
    whatsappPhone: string;
    locationLabel: string;
    locationLat: number;
    locationLng: number;
  }
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const cleanStoreName = data.storeName.trim().slice(0, 80);
  const cleanPhone = data.whatsappPhone.trim().slice(0, 24);
  const cleanLabel = data.locationLabel.trim().slice(0, 200);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'partners', safeUid), {
      storeName: cleanStoreName,
      description: data.description.trim().slice(0, 300),
      whatsappPhone: cleanPhone,
      locationLabel: cleanLabel,
      locationLat: Number(data.locationLat.toFixed(6)),
      locationLng: Number(data.locationLng.toFixed(6)),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', safeUid), {
      storeName: cleanStoreName,
      phone: cleanPhone,
      address: cleanLabel,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `partners/${safeUid}`);
  }
}

export async function fetchPublicPartners(): Promise<PartnerStore[]> {
  try {
    const snap = await getDocs(query(collection(db, 'partners'), limit(50)));
    return snap.docs.map((d) => ({
      ...(d.data() as PartnerStore),
      uid: d.id,
    }));
  } catch (error) {
    console.warn('Unable to fetch partners:', error);
    return [];
  }
}

export async function adminSetPartnerStatus(
  partnerUid: string,
  status: PartnerStoreStatus,
  options?: { rejectionReason?: string; adminUid?: string | null }
): Promise<void> {
  const safeUid = sanitizeId(partnerUid);
  const reviewerUid = options?.adminUid || auth.currentUser?.uid || '';
  try {
    await updateDoc(doc(db, 'partners', safeUid), {
      status,
      rejectionReason:
        status === 'rejected'
          ? (options?.rejectionReason || '').trim().slice(0, 300)
          : '',
      reviewedAt: serverTimestamp(),
      ...(reviewerUid ? { reviewedBy: sanitizeId(reviewerUid) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `partners/${safeUid}`);
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    if (!snap.exists()) return { platformFeeRate: DEFAULT_PLATFORM_FEE_RATE };
    const data = snap.data() as Partial<PlatformSettings>;
    const rate =
      typeof data.platformFeeRate === 'number' && Number.isFinite(data.platformFeeRate)
        ? Math.max(0, Math.min(50, data.platformFeeRate))
        : DEFAULT_PLATFORM_FEE_RATE;
    return { platformFeeRate: rate, updatedAt: data.updatedAt };
  } catch {
    return { platformFeeRate: DEFAULT_PLATFORM_FEE_RATE };
  }
}

export async function adminUpdatePlatformFeeRate(rate: number): Promise<void> {
  const safeRate = Math.max(0, Math.min(50, Number(rate.toFixed(1))));
  try {
    await setDoc(doc(db, 'settings', 'platform'), {
      platformFeeRate: safeRate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/platform');
  }
}

export async function fetchBookedSlots(): Promise<BookedSlot[]> {
  try {
    const q = query(
      collection(db, 'booked_slots'),
      where('status', '==', 'active'),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as BookedSlot),
      id: d.id,
    }));
  } catch (error) {
    console.warn('Unable to fetch booked_slots:', error);
    return [];
  }
}

export async function createBlockedSlot(payload: {
  vehicleId: string;
  partnerId?: string;
  startDate: string;
  endDate: string;
  quantity: number;
  note?: string;
}): Promise<BookedSlot> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Silakan masuk terlebih dahulu.');
  const id = sanitizeId(`slot-blk-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`);
  const slot: Omit<BookedSlot, 'createdAt'> = {
    id,
    vehicleId: sanitizeId(payload.vehicleId),
    ...(payload.partnerId ? { partnerId: sanitizeId(payload.partnerId) } : {}),
    startDate: payload.startDate,
    endDate: payload.endDate,
    quantity: Math.max(1, Math.min(999, Math.round(payload.quantity))),
    type: 'blocked',
    status: 'active',
    ...(payload.note?.trim() ? { note: payload.note.trim().slice(0, 100) } : {}),
    createdBy: uid,
  };
  try {
    await setDoc(doc(db, 'booked_slots', id), {
      ...slot,
      createdAt: serverTimestamp(),
    });
    return slot;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `booked_slots/${id}`);
  }
}

export async function deleteBookedSlot(slotId: string): Promise<void> {
  const safeId = sanitizeId(slotId);
  try {
    await deleteDoc(doc(db, 'booked_slots', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `booked_slots/${safeId}`);
  }
}

export async function fetchPublicReviews(): Promise<Review[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reviews'), limit(200)));
    return snap.docs
      .map((d) => ({ ...(d.data() as Review), id: d.id }))
      .sort((a, b) => (b.id > a.id ? 1 : -1));
  } catch (error) {
    console.warn('Unable to fetch reviews:', error);
    return [];
  }
}

export async function submitReviewAndUpdateRating(payload: {
  booking: Booking;
  rating: number;
  comment: string;
  existingReviewsForVehicle: Review[];
}): Promise<Review> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Silakan masuk terlebih dahulu.');
  const reviewId = sanitizeId(payload.booking.id);
  const clampedRating = Math.max(1, Math.min(5, Math.round(payload.rating)));
  const review: Omit<Review, 'createdAt'> = {
    id: reviewId,
    bookingId: payload.booking.id,
    vehicleId: payload.booking.vehicleId,
    ...(payload.booking.partnerId ? { partnerId: payload.booking.partnerId } : {}),
    customerId: uid,
    customerName: (payload.booking.customerName || 'Penyewa').slice(0, 80),
    rating: clampedRating,
    comment: payload.comment.trim().slice(0, 400),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'reviews', reviewId), {
      ...review,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'bookings', payload.booking.id), {
      reviewSubmitted: true,
      updatedAt: serverTimestamp(),
    });

    const vehRef = doc(db, 'vehicles', sanitizeId(payload.booking.vehicleId));
    const vehSnap = await getDoc(vehRef).catch(() => null);
    if (vehSnap && vehSnap.exists()) {
      const priorRatings = payload.existingReviewsForVehicle
        .filter((r) => r.id !== reviewId)
        .map((r) => r.rating);
      const totalCount = priorRatings.length + 1;
      const sumRatings = priorRatings.reduce((acc, r) => acc + r, 0) + clampedRating;
      const avgRating = Number((sumRatings / totalCount).toFixed(1));
      batch.update(vehRef, {
        rating: avgRating,
        reviewCount: totalCount,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return review;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reviews/${reviewId}`);
  }
}

export async function fetchUserFavorites(uid: string): Promise<Favorite[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'favorites'),
      where('userId', '==', safeUid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Favorite), id: d.id }));
  } catch (error) {
    console.warn('Unable to fetch favorites:', error);
    return [];
  }
}

export async function toggleFavorite(
  uid: string,
  vehicleId: string,
  currentlyFavorited: boolean
): Promise<boolean> {
  const safeUid = sanitizeId(uid);
  const safeVehicleId = sanitizeId(vehicleId);
  const favId = sanitizeId(`${safeUid}_${safeVehicleId}`);
  const ref = doc(db, 'favorites', favId);
  try {
    if (currentlyFavorited) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, {
      id: favId,
      userId: safeUid,
      vehicleId: safeVehicleId,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      currentlyFavorited ? OperationType.DELETE : OperationType.CREATE,
      `favorites/${favId}`
    );
  }
}

export async function fetchBookingKtp(
  bookingId: string
): Promise<{ idCardImage: string; idCardType: IdCardType } | null> {
  const safeId = sanitizeId(bookingId);
  try {
    const snap = await getDoc(doc(db, 'bookings', safeId, 'private', 'ktp'));
    if (!snap.exists()) return null;
    const data = snap.data() as { idCardImage?: string; idCardType?: IdCardType };
    if (!data.idCardImage) return null;
    return {
      idCardImage: data.idCardImage,
      idCardType: data.idCardType || 'KTP',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `bookings/${safeId}/private/ktp`);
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
        ...(vehicle.ownerId?.trim()
          ? { ownerId: sanitizeId(vehicle.ownerId) }
          : {}),
        ...(typeof vehicle.reviewCount === 'number' && Number.isFinite(vehicle.reviewCount)
          ? { reviewCount: Math.max(0, Math.round(vehicle.reviewCount)) }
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
    ...(vehicle.ownerId?.trim()
      ? { ownerId: sanitizeId(vehicle.ownerId) }
      : {}),
    ...(typeof vehicle.reviewCount === 'number' && Number.isFinite(vehicle.reviewCount)
      ? { reviewCount: Math.max(0, Math.round(vehicle.reviewCount)) }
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
  quantity?: number;
  withDriver: boolean;
  paymentMethod: PaymentMethod;
  insuranceFee: number;
  platformFeeRate?: number;
  idCardImage?: string;
  idCardType?: IdCardType;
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
  const slotId = sanitizeId(`slot-${bookingId}`);
  const driverPick = DEFAULT_DRIVERS[Math.floor(Math.random() * DEFAULT_DRIVERS.length)];

  const quantity = Math.max(1, Math.min(999, Math.round(payload.quantity ?? 1)));
  const feeRate = Math.max(
    0,
    Math.min(50, payload.platformFeeRate ?? DEFAULT_PLATFORM_FEE_RATE)
  );
  const basePrice = Math.round(payload.vehicle.dailyRate * payload.days * quantity);
  const driverFee = payload.withDriver
    ? Math.round(payload.vehicle.driverFeePerDay)
    : 0;
  const insuranceFee = Math.round(payload.insuranceFee);
  const totalAmount = basePrice + driverFee + insuranceFee;
  const { platformFee, partnerPayout } = calculateCommission(
    basePrice,
    driverFee,
    feeRate
  );
  const partnerId = payload.vehicle.ownerId ? sanitizeId(payload.vehicle.ownerId) : '';
  const hasIdCard = Boolean(payload.idCardImage && payload.idCardImage.startsWith('data:image/'));

  const paymentRef = `PAY-${bookingCode.replace('LJR-', '')}-${String(Date.now()).slice(-4)}`;

  const booking: Booking = {
    id: bookingId,
    bookingCode,
    customerId: user.uid,
    ...(partnerId ? { partnerId } : {}),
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
    quantity,
    withDriver: payload.withDriver,
    driverName: payload.withDriver ? driverPick.name : 'Ambil Sendiri',
    driverPhone: payload.withDriver ? driverPick.phone : '-',
    basePrice,
    driverFee,
    insuranceFee,
    totalAmount,
    platformFeeRate: feeRate,
    platformFee,
    partnerPayout,
    hasIdCard,
    reviewSubmitted: false,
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
    ...(partnerId ? { partnerId } : {}),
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
    batch.set(doc(db, 'booked_slots', slotId), {
      id: slotId,
      vehicleId: payload.vehicle.id,
      ...(partnerId ? { partnerId } : {}),
      bookingId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      quantity,
      type: 'booking',
      status: 'active',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
    if (hasIdCard && payload.idCardImage) {
      batch.set(doc(db, 'bookings', bookingId, 'private', 'ktp'), {
        bookingId,
        customerId: user.uid,
        idCardImage: payload.idCardImage.slice(0, 200000),
        idCardType: payload.idCardType || 'KTP',
        createdAt: serverTimestamp(),
      });
    }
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
    const safeId = sanitizeId(bookingId);
    const slotId = sanitizeId(`slot-${safeId}`);
    const slotRef = doc(db, 'booked_slots', slotId);
    const slotSnap = await getDoc(slotRef).catch(() => null);

    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', safeId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    if (slotSnap && slotSnap.exists()) {
      batch.update(slotRef, { status: 'cancelled' });
    }
    await batch.commit();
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

    if (newStatus === 'cancelled') {
      const slotRef = doc(db, 'booked_slots', sanitizeId(`slot-${booking.id}`));
      const slotSnap = await getDoc(slotRef).catch(() => null);
      if (slotSnap && slotSnap.exists()) {
        batch.update(slotRef, { status: 'cancelled' });
      }
    }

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
      ...(booking.partnerId ? { partnerId: sanitizeId(booking.partnerId) } : {}),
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
