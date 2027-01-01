import { Timestamp } from 'firebase/firestore';

export type VehicleCategory =
  | 'Kamera & Studio'
  | 'Outdoor & Camping'
  | 'Audio & Event'
  | 'Perkakas & Proyek'
  | 'Elektronik & Kantor'
  | 'Olahraga & Hobi'
  | 'Perlengkapan Rumah'
  | 'MPV'
  | 'SUV'
  | 'Sedan EV'
  | 'Hatchback'
  | 'Eksekutif'
  | 'Matic'
  | 'Maxi Skuter'
  | 'Motor Listrik'
  | 'Sport';
export type ItemCondition = 'Baru' | 'Sangat Baik' | 'Baik';
export type CityOption = 'Jakarta' | 'Bandung' | 'Bali' | 'Surabaya';
export type TransmissionType = 'Otomatis' | 'Manual';
export type FuelType = 'Bensin' | 'Hybrid' | 'Listrik' | 'Diesel';
export type VehicleStatus = 'available' | 'rented' | 'maintenance';
export type PaymentMethod = 'QRIS' | 'VA_BCA' | 'VA_MANDIRI' | 'VA_BNI' | 'EWALLET' | 'CARD';
export type PaymentStatus = 'paid' | 'pending' | 'refunded';
export type BookingStatus = 'confirmed' | 'en_route' | 'active' | 'completed' | 'cancelled';
export type DriverTrackStatus = 'menuju_lokasi' | 'tiba' | 'dalam_perjalanan' | 'selesai';
export type WhatsappMessageType =
  | 'booking_confirmed'
  | 'driver_assigned'
  | 'driver_arriving'
  | 'trip_completed'
  | 'payment_receipt';
export type ExpenseCategory = 'BBM' | 'Servis' | 'Asuransi' | 'Gaji Supir' | 'Perawatan' | 'Lainnya';

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const BOOKING_CODE_PATTERN = /^[A-Z0-9\-]+$/;

export type UserRole = 'customer' | 'partner' | 'admin';
export type IdCardType = 'KTP' | 'SIM' | 'Paspor / Lainnya';
export const ID_CARD_TYPES: IdCardType[] = ['KTP', 'SIM', 'Paspor / Lainnya'];
export const DEFAULT_PLATFORM_FEE_RATE = 10;

export interface Vehicle {
  id: string;
  name: string;
  brand: string;
  category: VehicleCategory;
  city: CityOption;
  transmission: TransmissionType;
  seats: number;
  luggage: number;
  fuel: FuelType;
  year: number;
  plateNumber: string;
  dailyRate: number;
  driverFeePerDay: number;
  status: VehicleStatus;
  imageUrl: string;
  imageUrls?: string[];
  description: string;
  locationLabel?: string;
  locationLat?: number;
  locationLng?: number;
  condition?: ItemCondition;
  stock?: number;
  deposit?: number;
  ownerName?: string;
  ownerId?: string;
  reviewCount?: number;
  features: string[];
  rating: number;
  totalTrips: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  city: string;
  address?: string;
  customerAddress?: string;
  storeName?: string;
  role: UserRole;
  isCustomer?: boolean;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export function hasCustomerAccess(profile: UserProfile | null | undefined): boolean {
  return Boolean(profile && (profile.role === 'customer' || profile.isCustomer === true));
}

export type PartnerStoreStatus = 'pending' | 'active' | 'rejected' | 'suspended';

export interface PartnerStore {
  uid: string;
  storeName: string;
  description: string;
  whatsappPhone: string;
  locationLabel: string;
  locationLat: number;
  locationLng: number;
  status: PartnerStoreStatus;
  hasIdCard?: boolean;
  termsAccepted?: boolean;
  termsVersion?: string;
  termsAcceptedAt?: Timestamp | string;
  rejectionReason?: string;
  reviewedAt?: Timestamp | string;
  reviewedBy?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface PartnerKtp {
  partnerUid: string;
  idCardType: IdCardType;
  idCardImage: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface Booking {
  id: string;
  bookingCode: string;
  customerId: string;
  partnerId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  vehicleId: string;
  vehicleName: string;
  vehiclePlate: string;
  vehicleImage: string;
  city: CityOption;
  pickupLocation: string;
  dropoffLocation: string;
  startDate: string;
  endDate: string;
  days: number;
  quantity?: number;
  withDriver: boolean;
  driverName: string;
  driverPhone: string;
  basePrice: number;
  driverFee: number;
  insuranceFee: number;
  totalAmount: number;
  platformFeeRate?: number;
  platformFee?: number;
  partnerPayout?: number;
  hasIdCard?: boolean;
  reviewSubmitted?: boolean;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string;
  status: BookingStatus;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface BookingKtp {
  bookingId: string;
  customerId: string;
  idCardImage: string;
  idCardType: IdCardType;
  createdAt?: Timestamp | string;
}

export interface BookedSlot {
  id: string;
  vehicleId: string;
  partnerId?: string;
  bookingId?: string;
  startDate: string;
  endDate: string;
  quantity: number;
  type: 'booking' | 'blocked';
  status: 'active' | 'cancelled';
  note?: string;
  createdBy: string;
  createdAt?: Timestamp | string;
}

export interface Review {
  id: string;
  bookingId: string;
  vehicleId: string;
  partnerId?: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt?: Timestamp | string;
}

export interface Favorite {
  id: string;
  userId: string;
  vehicleId: string;
  createdAt?: Timestamp | string;
}

export interface PlatformSettings {
  platformFeeRate: number;
  updatedAt?: Timestamp | string;
}

export interface DriverLocation {
  bookingId: string;
  bookingCode: string;
  customerId: string;
  driverName: string;
  driverPhone: string;
  vehicleName: string;
  vehiclePlate: string;
  status: DriverTrackStatus;
  lat: number;
  lng: number;
  pickupLat: number;
  pickupLng: number;
  destLat: number;
  destLng: number;
  heading: number;
  speedKmh: number;
  etaMinutes: number;
  stepIndex: number;
  updatedAt?: Timestamp | string;
}

export interface WhatsappLog {
  id: string;
  bookingId: string;
  bookingCode: string;
  customerId: string;
  partnerId?: string;
  recipientName: string;
  recipientPhone: string;
  messageType: WhatsappMessageType;
  messageBody: string;
  deliveryStatus: 'sent' | 'queued' | 'opened';
  createdAt?: Timestamp | string;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  vehicleId: string;
  vehicleName: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | string;
}

export const ITEM_CATEGORIES: VehicleCategory[] = [
  'Kamera & Studio',
  'Outdoor & Camping',
  'Audio & Event',
  'Perkakas & Proyek',
  'Elektronik & Kantor',
  'Olahraga & Hobi',
  'Perlengkapan Rumah',
];

export const ITEM_CONDITIONS: ItemCondition[] = ['Baru', 'Sangat Baik', 'Baik'];

export const CAR_CATEGORIES: VehicleCategory[] = [
  'MPV',
  'SUV',
  'Sedan EV',
  'Hatchback',
  'Eksekutif',
];

export const MOTORCYCLE_CATEGORIES: VehicleCategory[] = [
  'Matic',
  'Maxi Skuter',
  'Motor Listrik',
  'Sport',
];

export const VEHICLE_CATEGORIES: VehicleCategory[] = [
  ...ITEM_CATEGORIES,
  ...CAR_CATEGORIES,
  ...MOTORCYCLE_CATEGORIES,
];

export function isMotorcycleCategory(category: VehicleCategory): boolean {
  return MOTORCYCLE_CATEGORIES.includes(category);
}

export const CITIES: CityOption[] = ['Jakarta', 'Bandung', 'Bali', 'Surabaya'];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { label: string; desc: string }> = {
  QRIS: { label: 'QRIS Instan', desc: 'Scan via BCA, GoPay, OVO, Dana' },
  VA_BCA: { label: 'Virtual Account BCA', desc: 'Verifikasi otomatis 24 jam' },
  VA_MANDIRI: { label: 'Virtual Account Mandiri', desc: 'Livin’ by Mandiri instan' },
  VA_BNI: { label: 'Virtual Account BNI', desc: 'Konfirmasi otomatis real-time' },
  EWALLET: { label: 'E-Wallet (GoPay / OVO)', desc: 'Langsung terbayar tanpa biaya admin' },
  CARD: { label: 'Kartu Kredit / Debit', desc: 'Visa, Mastercard, JCB aman' },
};

export const STATUS_LABELS: Record<BookingStatus, { label: string; className: string }> = {
  confirmed: { label: 'Dikonfirmasi', className: 'text-teal-800' },
  en_route: { label: 'Sedang Diantar', className: 'text-amber-800' },
  active: { label: 'Sedang Disewa', className: 'text-sky-800' },
  completed: { label: 'Selesai', className: 'text-slate-700' },
  cancelled: { label: 'Dibatalkan', className: 'text-red-700' },
};

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, { label: string; className: string }> = {
  available: { label: 'Tersedia', className: 'text-teal-700' },
  rented: { label: 'Sedang Disewa', className: 'text-amber-700' },
  maintenance: { label: 'Perawatan', className: 'text-red-700' },
};

export const DRIVER_STATUS_LABELS: Record<DriverTrackStatus, string> = {
  menuju_lokasi: 'Kurir menuju lokasi',
  tiba: 'Tiba di lokasi antar',
  dalam_perjalanan: 'Dalam pengantaran',
  selesai: 'Pengantaran selesai',
};
