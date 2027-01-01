import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BookedSlot,
  Booking,
  BookingStatus,
  CAR_CATEGORIES,
  hasCustomerAccess,
  ID_CARD_TYPES,
  IdCardType,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ItemCondition,
  MOTORCYCLE_CATEGORIES,
  PartnerStore,
  STATUS_LABELS,
  UserProfile,
  Vehicle,
  VEHICLE_STATUS_LABELS,
  VehicleCategory,
  VehicleStatus,
} from '../types';
import { MANADO_DEFAULT_ROUTE } from '../data/fleetData';
import { PARTNER_TERMS_VERSION } from '../data/partnerTerms';
import {
  formatDateTime,
  formatIDR,
  formatShortDate,
  getTodayISO,
  parseRupiahInput,
  sanitizeDigitsInput,
  sanitizeId,
} from '../utils/format';
import { compressImageFile, MAX_IMAGE_DATA_LENGTH } from '../utils/imageUpload';
import { ADMIN_WHATSAPP_NUMBER, buildWhatsappUrl } from '../utils/whatsapp';
import {
  adminUpdateBookingAndNotify,
  createBlockedSlot,
  deleteBookedSlot,
  fetchBookingKtp,
  removeVehicle,
  resubmitPartnerKtp,
  setVehicleStatus,
  updatePartnerStore,
  upsertVehicle,
} from '../services/firestoreService';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import { LocationMapPicker } from './LocationMapPicker';
import { VehicleImage } from './VehicleImage';
import { PartnerTermsModal } from './PartnerTermsModal';

interface PartnerConsoleViewProps {
  userSignedIn: boolean;
  userProfile: UserProfile | null;
  partnerStore: PartnerStore | null;
  vehicles: Vehicle[];
  bookings: Booking[];
  bookedSlots: BookedSlot[];
  platformFeeRate: number;
  onOpenPartnerSignup: () => void;
  onOpenCustomerSignup?: () => void;
  onGoToOrders?: () => void;
  onRefreshVehicles: () => Promise<void>;
  onRefreshSlots: () => Promise<void>;
  onPartnerUpdated: (next: PartnerStore) => void;
}

const DEFAULT_IMG = '/src/assets/images/gear_camera_kit_1798701959649.jpg';

export const PartnerConsoleView: React.FC<PartnerConsoleViewProps> = ({
  userSignedIn,
  userProfile,
  partnerStore,
  vehicles,
  bookings,
  bookedSlots,
  platformFeeRate,
  onOpenPartnerSignup,
  onOpenCustomerSignup,
  onGoToOrders,
  onRefreshVehicles,
  onRefreshSlots,
  onPartnerUpdated,
}) => {
  const [tab, setTab] = useState<'items' | 'calendar' | 'orders' | 'finance'>('items');
  const [feedback, setFeedback] = useState('');

  // Own items & bookings
  const partnerUid = userProfile?.uid || '';
  const myItems = useMemo(
    () => vehicles.filter((v) => v.ownerId === partnerUid),
    [vehicles, partnerUid]
  );
  const myBookings = useMemo(
    () => bookings.filter((b) => b.partnerId === partnerUid),
    [bookings, partnerUid]
  );

  // Add/Edit Item modal state
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<Vehicle | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemBrand, setItemBrand] = useState('');
  const [itemSku, setItemSku] = useState('');
  const [itemCategory, setItemCategory] = useState<VehicleCategory>('Kamera & Studio');
  const [itemCondition, setItemCondition] = useState<ItemCondition>('Sangat Baik');
  const [itemStock, setItemStock] = useState('1');
  const [itemRate, setItemRate] = useState('150000');
  const [itemDeliveryFee, setItemDeliveryFee] = useState('25000');
  const [itemDeposit, setItemDeposit] = useState('200000');
  const [itemDesc, setItemDesc] = useState('Kondisi terawat, siap pakai lengkap aksesoris.');
  const [itemLocationLabel, setItemLocationLabel] = useState(
    partnerStore?.locationLabel || MANADO_DEFAULT_ROUTE.pickup.label
  );
  const [itemLocationLat, setItemLocationLat] = useState(
    partnerStore?.locationLat || MANADO_DEFAULT_ROUTE.pickup.lat
  );
  const [itemLocationLng, setItemLocationLng] = useState(
    partnerStore?.locationLng || MANADO_DEFAULT_ROUTE.pickup.lng
  );
  const [itemPhotos, setItemPhotos] = useState<string[]>(['', '', '', '']);
  const [itemPhotoSizes, setItemPhotoSizes] = useState<(number | null)[]>([null, null, null, null]);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [itemFormError, setItemFormError] = useState('');

  // Calendar Block state
  const [selectedCalItemId, setSelectedCalItemId] = useState('');
  const [blockStart, setBlockStart] = useState(getTodayISO(0));
  const [blockEnd, setBlockEnd] = useState(getTodayISO(1));
  const [blockNote, setBlockNote] = useState('Perawatan unit / sewa offline');
  const [blockingBusy, setBlockingBusy] = useState(false);

  // KTP Viewer modal
  const [ktpModal, setKtpModal] = useState<{
    bookingCode: string;
    customerName: string;
    loading: boolean;
    image?: string;
    type?: IdCardType;
    error?: string;
  } | null>(null);

  // Store profile form
  const [storeName, setStoreName] = useState(partnerStore?.storeName || userProfile?.storeName || '');
  const [storeDesc, setStoreDesc] = useState(partnerStore?.description || '');
  const [storeWa, setStoreWa] = useState(partnerStore?.whatsappPhone || userProfile?.phone || '');
  const [storeLabel, setStoreLabel] = useState(
    partnerStore?.locationLabel || MANADO_DEFAULT_ROUTE.pickup.label
  );
  const [storeLat, setStoreLat] = useState(
    partnerStore?.locationLat || MANADO_DEFAULT_ROUTE.pickup.lat
  );
  const [storeLng, setStoreLng] = useState(
    partnerStore?.locationLng || MANADO_DEFAULT_ROUTE.pickup.lng
  );
  const [savingStore, setSavingStore] = useState(false);

  // KTP Resubmit & Terms modal state
  const [resubmitType, setResubmitType] = useState<IdCardType>('KTP');
  const [resubmitImage, setResubmitImage] = useState('');
  const [resubmitSizeKB, setResubmitSizeKB] = useState<number | null>(null);
  const [uploadingResubmit, setUploadingResubmit] = useState(false);
  const [submittingResubmit, setSubmittingResubmit] = useState(false);
  const [resubmitError, setResubmitError] = useState('');
  const [showTermsModal, setShowTermsModal] = useState(false);

  useEffect(() => {
    if (partnerStore) {
      setStoreName(partnerStore.storeName);
      setStoreDesc(partnerStore.description);
      setStoreWa(partnerStore.whatsappPhone);
      setStoreLabel(partnerStore.locationLabel);
      setStoreLat(partnerStore.locationLat);
      setStoreLng(partnerStore.locationLng);
    }
  }, [partnerStore]);

  useEffect(() => {
    if (!selectedCalItemId && myItems.length > 0) {
      setSelectedCalItemId(myItems[0].id);
    }
  }, [myItems, selectedCalItemId]);

  const financeStats = useMemo(() => {
    const valid = myBookings.filter(
      (b) => b.paymentStatus === 'paid' && b.status !== 'cancelled'
    );
    const gross = valid.reduce((s, b) => s + b.basePrice + b.driverFee, 0);
    const fee = valid.reduce((s, b) => s + (b.platformFee ?? 0), 0);
    const net = valid.reduce(
      (s, b) => s + (b.partnerPayout ?? Math.max(0, b.basePrice + b.driverFee - (b.platformFee ?? 0))),
      0
    );
    return { gross, fee, net, count: valid.length };
  }, [myBookings]);

  const blockedForPartner = useMemo(
    () =>
      bookedSlots.filter(
        (s) =>
          s.type === 'blocked' &&
          (s.partnerId === partnerUid || myItems.some((i) => i.id === s.vehicleId))
      ),
    [bookedSlots, partnerUid, myItems]
  );

  if (!userSignedIn || userProfile?.role !== 'partner') {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <Store className="w-10 h-10 text-teal-700 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Console Mitra SewaKlikAja
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {userSignedIn && userProfile?.role === 'customer'
            ? 'Akun Anda saat ini terdaftar sebagai Penyewa. Sesuai aturan pemisahan peran, silakan daftar sebagai Mitra menggunakan akun Google berbeda untuk mulai menyewakan barang.'
            : 'Daftarkan toko sewa Anda secara gratis dan langsung tayang di Beranda SewaKlikAja Manado. Kelola stok, jadwal blokir, pesanan masuk, serta pantau komisi secara transparan.'}
        </p>
        <button
          type="button"
          onClick={onOpenPartnerSignup}
          className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
        >
          Daftar Jadi Mitra Sekarang
        </button>
      </div>
    );
  }

  const partnerStatus = partnerStore?.status || 'pending';
  const isStoreActive = partnerStatus === 'active';

  const statusBadgeText =
    partnerStatus === 'active'
      ? 'Terverifikasi · Aktif'
      : partnerStatus === 'pending'
        ? 'Menunggu Verifikasi Admin'
        : partnerStatus === 'rejected'
          ? 'Ditolak · Perlu Perbaikan KTP'
          : 'Ditangguhkan';

  const openAddItem = () => {
    if (!isStoreActive) {
      setFeedback(
        partnerStatus === 'pending'
          ? 'Toko Anda masih menunggu verifikasi KTP oleh Admin sebelum dapat menayangkan barang.'
          : partnerStatus === 'rejected'
            ? 'Unggah ulang foto KTP yang jelas agar toko Anda dapat diverifikasi kembali.'
            : 'Toko Anda sedang ditangguhkan. Hubungi Admin SewaKlikAja melalui WhatsApp.'
      );
      return;
    }
    setEditingItem(null);
    setItemName('');
    setItemBrand('');
    setItemSku(`MTR-${String(Date.now()).slice(-4)}`);
    setItemCategory('Kamera & Studio');
    setItemCondition('Sangat Baik');
    setItemStock('1');
    setItemRate('150000');
    setItemDeliveryFee('25000');
    setItemDeposit('200000');
    setItemDesc('Unit bersih, terawat, dan siap pakai lengkap dengan aksesoris utama.');
    setItemLocationLabel(partnerStore?.locationLabel || MANADO_DEFAULT_ROUTE.pickup.label);
    setItemLocationLat(partnerStore?.locationLat || MANADO_DEFAULT_ROUTE.pickup.lat);
    setItemLocationLng(partnerStore?.locationLng || MANADO_DEFAULT_ROUTE.pickup.lng);
    setItemPhotos(['', '', '', '']);
    setItemPhotoSizes([null, null, null, null]);
    setItemFormError('');
    setShowItemModal(true);
  };

  const openEditItem = (item: Vehicle) => {
    if (!isStoreActive) {
      setFeedback('Toko harus berstatus Aktif & Terverifikasi untuk mengubah data barang.');
      return;
    }
    setEditingItem(item);
    setItemName(item.name);
    setItemBrand(item.brand);
    setItemSku(item.plateNumber);
    setItemCategory(item.category);
    setItemCondition(item.condition || 'Sangat Baik');
    setItemStock(String(item.stock ?? 1));
    setItemRate(String(Math.round(item.dailyRate)));
    setItemDeliveryFee(String(Math.round(item.driverFeePerDay)));
    setItemDeposit(String(Math.round(item.deposit ?? 0)));
    setItemDesc(item.description);
    setItemLocationLabel(item.locationLabel || partnerStore?.locationLabel || MANADO_DEFAULT_ROUTE.pickup.label);
    setItemLocationLat(item.locationLat ?? partnerStore?.locationLat ?? MANADO_DEFAULT_ROUTE.pickup.lat);
    setItemLocationLng(item.locationLng ?? partnerStore?.locationLng ?? MANADO_DEFAULT_ROUTE.pickup.lng);
    const existing = [item.imageUrl, ...(item.imageUrls || [])].filter(Boolean);
    const uniq = Array.from(new Set(existing)).slice(0, 4);
    setItemPhotos([uniq[0] || '', uniq[1] || '', uniq[2] || '', uniq[3] || '']);
    setItemPhotoSizes([null, null, null, null]);
    setItemFormError('');
    setShowItemModal(true);
  };

  const handlePickPhoto = async (slotIdx: number, file: File | null) => {
    if (!file) return;
    setItemFormError('');
    setUploadingSlot(slotIdx);
    try {
      const { dataUrl, sizeKB } = await compressImageFile(file);
      setItemPhotos((prev) => prev.map((u, i) => (i === slotIdx ? dataUrl : u)));
      setItemPhotoSizes((prev) => prev.map((s, i) => (i === slotIdx ? sizeKB : s)));
    } catch (err) {
      setItemFormError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStoreActive) {
      setItemFormError('Toko belum aktif atau sedang ditangguhkan oleh admin.');
      return;
    }
    if (itemName.trim().length < 2) {
      setItemFormError('Nama barang / alat minimal 2 karakter.');
      return;
    }
    if (itemBrand.trim().length > 0 && itemBrand.trim().length < 2) {
      setItemFormError('Merek barang minimal 2 karakter (atau kosongkan).');
      return;
    }
    if (itemSku.trim().length > 0 && itemSku.trim().length < 3) {
      setItemFormError('Kode / Plat nomor minimal 3 karakter (atau kosongkan).');
      return;
    }
    if (uploadingSlot !== null) {
      setItemFormError('Tunggu proses kompresi foto selesai.');
      return;
    }
    setItemFormError('');

    const rawPhotos = itemPhotos.map((u) => u.trim()).filter(Boolean);
    let totalChars = 0;
    for (const u of rawPhotos) {
      if (u.length > MAX_IMAGE_DATA_LENGTH) {
        setItemFormError('Ukuran salah satu foto terlalu besar. Unggah ulang.');
        return;
      }
      totalChars += u.length;
    }
    if (totalChars > 760_000) {
      setItemFormError('Total ukuran 4 foto terlalu besar.');
      return;
    }

    const parsedRate = parseRupiahInput(itemRate);
    const parsedDelivery = parseRupiahInput(itemDeliveryFee);
    const parsedDeposit = parseRupiahInput(itemDeposit);
    const parsedStock = itemStock.trim() === '' ? 1 : parseRupiahInput(itemStock);

    if (!Number.isFinite(parsedRate) || parsedRate < 1 || parsedRate > 100_000_000) {
      setItemFormError('Masukkan tarif sewa per hari yang valid (Rp 1 – Rp 100.000.000).');
      return;
    }
    if (!Number.isFinite(parsedDelivery) || parsedDelivery < 0 || parsedDelivery > 20_000_000) {
      setItemFormError('Masukkan biaya antar yang valid (Rp 0 – Rp 20.000.000).');
      return;
    }
    if (!Number.isFinite(parsedDeposit) || parsedDeposit < 0 || parsedDeposit > 100_000_000) {
      setItemFormError('Masukkan deposit jaminan yang valid (Rp 0 – Rp 100.000.000).');
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > 999) {
      setItemFormError('Masukkan jumlah stok antara 0 sampai 999 unit.');
      return;
    }

    setSavingItem(true);
    try {
      const uniquePhotos = Array.from(new Set(rawPhotos)).slice(0, 4);
      const primary = uniquePhotos[0] || DEFAULT_IMG;
      const gallery = uniquePhotos.length > 0 ? uniquePhotos : [primary];
      const id = editingItem
        ? editingItem.id
        : sanitizeId(`mitra-${itemName.toLowerCase().replace(/\s+/g, '-')}-${Date.now().toString().slice(-4)}`);

      await upsertVehicle(
        {
          id,
          name: itemName,
          brand: itemBrand.trim() || 'Umum',
          category: itemCategory,
          city: 'Jakarta',
          locationLabel:
            itemLocationLabel.trim() || `${itemLocationLat.toFixed(5)}, ${itemLocationLng.toFixed(5)}`,
          locationLat: itemLocationLat,
          locationLng: itemLocationLng,
          condition: itemCondition,
          stock: parsedStock,
          deposit: parsedDeposit,
          ownerName: partnerStore?.storeName || userProfile.storeName || userProfile.displayName,
          ownerId: partnerUid,
          transmission: 'Otomatis',
          seats: 1,
          luggage: 1,
          fuel: 'Listrik',
          year: 2026,
          plateNumber: itemSku.trim() || 'MTR-ITEM',
          dailyRate: parsedRate,
          driverFeePerDay: parsedDelivery,
          status: editingItem ? editingItem.status : 'available',
          imageUrl: primary,
          imageUrls: gallery,
          description: itemDesc,
          features: [itemCondition, 'Milik Mitra Terdaftar', 'Siap antar/ambil'],
          rating: editingItem ? editingItem.rating : 5.0,
          reviewCount: editingItem ? editingItem.reviewCount || 0 : 0,
          totalTrips: editingItem ? editingItem.totalTrips : 0,
        },
        !editingItem
      );
      await onRefreshVehicles();
      setShowItemModal(false);
      setFeedback(
        editingItem
          ? `Barang "${itemName}" berhasil diperbarui.`
          : `Barang "${itemName}" berhasil ditambahkan & langsung tayang di Beranda.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan barang.';
      setItemFormError(msg.startsWith('{') ? 'Izin database ditolak. Periksa status toko Mitra Anda.' : msg);
    } finally {
      setSavingItem(false);
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetItem = myItems.find((i) => i.id === selectedCalItemId);
    if (!targetItem) return;
    setBlockingBusy(true);
    setFeedback('');
    try {
      await createBlockedSlot({
        vehicleId: targetItem.id,
        partnerId: partnerUid,
        startDate: blockStart,
        endDate: blockEnd < blockStart ? blockStart : blockEnd,
        quantity: Math.max(1, targetItem.stock ?? 1),
        note: blockNote,
      });
      await onRefreshSlots();
      setFeedback(`Tanggal ${formatShortDate(blockStart)}–${formatShortDate(blockEnd)} diblokir untuk ${targetItem.name}.`);
    } finally {
      setBlockingBusy(false);
    }
  };

  const handleViewKtp = async (b: Booking) => {
    setKtpModal({
      bookingCode: b.bookingCode,
      customerName: b.customerName,
      loading: true,
    });
    try {
      const res = await fetchBookingKtp(b.id);
      if (!res) {
        setKtpModal({
          bookingCode: b.bookingCode,
          customerName: b.customerName,
          loading: false,
          error: 'Penyewa tidak melampirkan foto jaminan pada pesanan ini.',
        });
      } else {
        setKtpModal({
          bookingCode: b.bookingCode,
          customerName: b.customerName,
          loading: false,
          image: res.idCardImage,
          type: res.idCardType,
        });
      }
    } catch {
      setKtpModal({
        bookingCode: b.bookingCode,
        customerName: b.customerName,
        loading: false,
        error: 'Gagal memuat dokumen jaminan.',
      });
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    setFeedback('');
    try {
      await updatePartnerStore(partnerUid, {
        storeName,
        description: storeDesc,
        whatsappPhone: storeWa,
        locationLabel: storeLabel,
        locationLat: storeLat,
        locationLng: storeLng,
      });
      onPartnerUpdated({
        ...(partnerStore || {}),
        uid: partnerUid,
        storeName: storeName.trim(),
        description: storeDesc.trim(),
        whatsappPhone: storeWa.trim(),
        locationLabel: storeLabel.trim(),
        locationLat: storeLat,
        locationLng: storeLng,
        status: partnerStore?.status || 'pending',
      });
      setFeedback('Profil toko Mitra berhasil diperbarui.');
    } finally {
      setSavingStore(false);
    }
  };

  const handlePickResubmitId = async (file: File | null) => {
    if (!file) return;
    setResubmitError('');
    setUploadingResubmit(true);
    try {
      const { dataUrl, sizeKB } = await compressImageFile(file);
      setResubmitImage(dataUrl);
      setResubmitSizeKB(sizeKB);
    } catch (err) {
      setResubmitError(err instanceof Error ? err.message : 'Gagal memproses foto identitas.');
    } finally {
      setUploadingResubmit(false);
    }
  };

  const handleResubmitKtp = async () => {
    if (!partnerStore) return;
    if (!resubmitImage) {
      setResubmitError('Mohon pilih foto KTP / identitas baru terlebih dahulu.');
      return;
    }
    setResubmitError('');
    setSubmittingResubmit(true);
    try {
      await resubmitPartnerKtp(partnerUid, {
        idCardType: resubmitType,
        idCardImage: resubmitImage,
      });
      onPartnerUpdated({
        ...partnerStore,
        status: 'pending',
        hasIdCard: true,
        rejectionReason: '',
      });
      setResubmitImage('');
      setResubmitSizeKB(null);
      setFeedback('Foto identitas baru berhasil dikirim. Menunggu verifikasi ulang oleh Admin.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim ulang foto identitas.';
      setResubmitError(
        msg.startsWith('{')
          ? 'Gagal mengirim ulang dokumen. Pastikan status toko masih Ditolak dan coba lagi.'
          : msg
      );
    } finally {
      setSubmittingResubmit(false);
    }
  };

  const activeCalItem = myItems.find((i) => i.id === selectedCalItemId) || myItems[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p
            className={`text-xs font-semibold ${
              partnerStatus === 'active'
                ? 'text-teal-700'
                : partnerStatus === 'pending'
                  ? 'text-amber-700'
                  : 'text-red-700'
            }`}
          >
            Console Mitra · {statusBadgeText}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            {partnerStore?.storeName || userProfile.storeName || 'Toko Mitra'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {myItems.length} barang tayang · {myBookings.length} pesanan masuk · Komisi platform {platformFeeRate}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {hasCustomerAccess(userProfile) ? (
            onGoToOrders && (
              <button
                type="button"
                onClick={onGoToOrders}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                Console Penyewa
              </button>
            )
          ) : (
            onOpenCustomerSignup && (
              <button
                type="button"
                onClick={onOpenCustomerSignup}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                Daftar Jadi Penyewa
              </button>
            )
          )}
          <button
            type="button"
            onClick={openAddItem}
            disabled={!isStoreActive}
            title={
              isStoreActive
                ? 'Tambah barang baru'
                : 'Menunggu verifikasi admin sebelum dapat menambah barang'
            }
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Barang
          </button>
        </div>
      </div>

      {/* Verification Status Banners */}
      {partnerStatus === 'pending' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm text-amber-950">
              <p className="font-bold">Pendaftaran Toko Sedang Diverifikasi Admin</p>
              <p className="text-amber-900 leading-relaxed">
                Admin SewaKlikAja sedang meninjau foto KTP dan data toko Anda. Setelah disetujui, tombol <strong>Tambah Barang</strong> akan aktif dan barang Anda dapat tayang di Beranda.
              </p>
              {partnerStore?.termsVersion && (
                <p className="text-[11px] text-amber-800 tabular-nums">
                  Kebijakan disetujui: Versi {partnerStore.termsVersion}
                  {partnerStore.termsAcceptedAt
                    ? ` · ${formatDateTime(partnerStore.termsAcceptedAt)}`
                    : ''}
                </p>
              )}
            </div>
          </div>
          <a
            href={buildWhatsappUrl(
              ADMIN_WHATSAPP_NUMBER,
              `Halo Admin SewaKlikAja, saya pemilik toko "${partnerStore?.storeName || userProfile.storeName || ''}" ingin menanyakan status verifikasi akun mitra.`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            Hubungi Admin (WA)
          </a>
        </div>
      )}

      {partnerStatus === 'rejected' && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs sm:text-sm text-red-950">
              <p className="font-bold">Verifikasi Toko Belum Disetujui</p>
              <p className="text-red-900 leading-relaxed">
                Alasan dari admin:{' '}
                <strong>
                  {partnerStore?.rejectionReason ||
                    'Foto identitas kurang jelas atau belum sesuai. Silakan unggah ulang foto KTP asli yang terbaca jelas.'}
                </strong>
              </p>
            </div>
          </div>

          <div className="bg-white border border-red-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="font-display text-sm font-bold text-slate-900">
                Unggah Ulang Foto Identitas Pemilik
              </p>
              <select
                value={resubmitType}
                onChange={(e) => setResubmitType(e.target.value as IdCardType)}
                aria-label="Jenis identitas unggah ulang"
                className="min-h-[36px] px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
              >
                {ID_CARD_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            {resubmitImage && (
              <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-50 max-w-sm">
                <img
                  src={resubmitImage}
                  alt={`Pratinjau ${resubmitType} baru`}
                  className="w-full max-h-48 object-contain"
                />
                {resubmitSizeKB !== null && (
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-[10px] font-medium text-white tabular-nums">
                    {resubmitSizeKB} KB
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setResubmitImage('');
                    setResubmitSizeKB(null);
                  }}
                  aria-label="Hapus foto unggah ulang"
                  className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-white border border-teal-700 rounded-lg hover:bg-teal-50 cursor-pointer ${
                  uploadingResubmit ? 'opacity-60 pointer-events-none' : ''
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
                    void handlePickResubmitId(f);
                  }}
                />
              </label>
              <label
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer ${
                  uploadingResubmit ? 'opacity-60 pointer-events-none' : ''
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
                    void handlePickResubmitId(f);
                  }}
                />
              </label>
              <button
                type="button"
                disabled={submittingResubmit || uploadingResubmit || !resubmitImage}
                onClick={() => void handleResubmitKtp()}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {submittingResubmit ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Kirim Ulang Verifikasi</span>
              </button>
            </div>

            {resubmitError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {resubmitError}
              </p>
            )}
          </div>
        </div>
      )}

      {partnerStatus === 'suspended' && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs sm:text-sm text-red-950">
              <p className="font-bold">Toko Anda Sedang Ditangguhkan</p>
              <p className="text-red-900">
                Penayangan barang baru sementara dibatasi. Hubungi Admin SewaKlikAja melalui WhatsApp untuk informasi dan pemulihan akun.
              </p>
            </div>
          </div>
          <a
            href={buildWhatsappUrl(
              ADMIN_WHATSAPP_NUMBER,
              `Halo Admin SewaKlikAja, saya pemilik toko "${partnerStore?.storeName || userProfile.storeName || ''}" ingin menanyakan penangguhan akun mitra.`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            Hubungi Admin (WA)
          </a>
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-teal-900 bg-teal-50 border border-teal-200 rounded-lg">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'items', label: `Barang & Stok (${myItems.length})` },
            { id: 'calendar', label: 'Kalender Blokir' },
            { id: 'orders', label: `Pesanan Masuk (${myBookings.length})` },
            { id: 'finance', label: 'Komisi & Profil Toko' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] px-4 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Own Items */}
      {tab === 'items' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {myItems.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-display text-base font-semibold text-slate-900">
                Belum ada barang di toko Anda
              </p>
              <p className="text-sm text-slate-600">
                {isStoreActive
                  ? 'Tambahkan alat atau barang pertama Anda — barang akan langsung tampil di Beranda SewaKlikAja.'
                  : 'Setelah akun toko Anda diverifikasi oleh Admin SewaKlikAja, Anda dapat mulai menambahkan barang di sini.'}
              </p>
              <button
                type="button"
                onClick={openAddItem}
                disabled={!isStoreActive}
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {isStoreActive ? 'Tambah Barang Pertama' : 'Menunggu Verifikasi Admin'}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Barang</th>
                    <th className="px-4 py-3 text-right">Stok</th>
                    <th className="px-4 py-3 text-right">Tarif/Hari</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myItems.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-3 min-w-[220px]">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-11 rounded overflow-hidden bg-slate-100 shrink-0">
                            <VehicleImage
                              src={v.imageUrl}
                              alt={v.name}
                              className="w-full h-full object-cover"
                              fallbackLabel={v.name}
                            />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{v.name}</p>
                            <p className="text-xs text-slate-500">
                              {v.category} · {v.plateNumber}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium">
                        {v.stock ?? 1}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                        {formatIDR(v.dailyRate)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={v.status}
                          onChange={async (e) => {
                            await setVehicleStatus(v, e.target.value as VehicleStatus);
                            await onRefreshVehicles();
                          }}
                          className={`text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 ${VEHICLE_STATUS_LABELS[v.status].className}`}
                        >
                          <option value="available">Tersedia</option>
                          <option value="rented">Sedang Disewa</option>
                          <option value="maintenance">Perawatan</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditItem(v)}
                            className="p-2 text-teal-700 hover:bg-teal-50 rounded-lg cursor-pointer"
                            title="Edit barang"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await removeVehicle(v.id);
                              await onRefreshVehicles();
                            }}
                            className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                            title="Hapus barang"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Availability Block Calendar */}
      {tab === 'calendar' && (
        myItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            Tambahkan minimal satu barang terlebih dahulu untuk mengatur blokir jadwal.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-teal-700" />
                  Kalender Ketersediaan Barang
                </h2>
                <select
                  value={activeCalItem?.id || ''}
                  onChange={(e) => setSelectedCalItemId(e.target.value)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {myItems.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} (Stok {i.stock ?? 1})
                    </option>
                  ))}
                </select>
              </div>
              {activeCalItem && (
                <AvailabilityCalendar
                  vehicleId={activeCalItem.id}
                  totalStock={activeCalItem.stock ?? 1}
                  slots={bookedSlots}
                  startDate={blockStart}
                  endDate={blockEnd}
                  onSelectRange={(s, e) => {
                    setBlockStart(s);
                    setBlockEnd(e);
                  }}
                />
              )}
            </div>

            <div className="lg:col-span-5 space-y-4">
              <form
                onSubmit={handleAddBlock}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Blokir Tanggal (Perawatan / Sewa Offline)
                </h3>
                <div className="grid grid-cols-2 gap-2.5 text-sm">
                  <label className="block">
                    <span className="text-xs text-slate-600 block mb-1">Dari</span>
                    <input
                      type="date"
                      value={blockStart}
                      onChange={(e) => setBlockStart(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-600 block mb-1">Sampai</span>
                    <input
                      type="date"
                      min={blockStart}
                      value={blockEnd}
                      onChange={(e) => setBlockEnd(e.target.value)}
                      className="w-full min-h-[38px] px-2.5 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </label>
                </div>
                <input
                  type="text"
                  maxLength={100}
                  value={blockNote}
                  onChange={(e) => setBlockNote(e.target.value)}
                  placeholder="Catatan blokir"
                  className="w-full min-h-[38px] px-3 text-sm border border-slate-200 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={blockingBusy}
                  className="w-full min-h-[42px] text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {blockingBusy ? 'Memblokir...' : 'Blokir Jadwal Ini'}
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Jadwal Diblokir Aktif ({blockedForPartner.length})
                </h3>
                {blockedForPartner.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada jadwal diblokir.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {blockedForPartner.map((s) => {
                      const item = myItems.find((i) => i.id === s.vehicleId);
                      return (
                        <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {item?.name || s.vehicleId}
                            </p>
                            <p className="text-slate-500 tabular-nums">
                              {formatShortDate(s.startDate)} – {formatShortDate(s.endDate)} · {s.note || 'Diblokir'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteBookedSlot(s.id);
                              await onRefreshSlots();
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                            title="Hapus blokir"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      )}

      {/* TAB 3: Incoming Bookings */}
      {tab === 'orders' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {myBookings.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              Belum ada pesanan masuk untuk barang toko Anda.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {myBookings.map((b) => {
                const netPayout =
                  b.partnerPayout ??
                  Math.max(0, b.basePrice + b.driverFee - (b.platformFee ?? 0));
                return (
                  <div key={b.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-slate-500 font-mono">
                        {b.bookingCode} · <span className={STATUS_LABELS[b.status].className}>{STATUS_LABELS[b.status].label}</span>
                      </p>
                      <p className="text-base font-bold text-slate-900">
                        {b.customerName}{' '}
                        <span className="text-xs font-mono font-normal text-slate-500">
                          ({b.customerPhone})
                        </span>
                      </p>
                      <p className="text-sm text-slate-800">
                        {b.vehicleName} × {b.quantity || 1} unit ·{' '}
                        <span className="tabular-nums text-slate-600">
                          {formatShortDate(b.startDate)} – {formatShortDate(b.endDate)} ({b.days} hr)
                        </span>
                      </p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        Harga {formatIDR(b.basePrice + b.driverFee)} · Komisi {b.platformFeeRate ?? platformFeeRate}% (-{formatIDR(b.platformFee ?? 0)}) ·{' '}
                        <span className="font-semibold text-teal-800">Hak Mitra {formatIDR(netPayout)}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={b.status}
                        onChange={async (e) => {
                          const next = e.target.value as BookingStatus;
                          await adminUpdateBookingAndNotify(b, next);
                          await onRefreshSlots();
                          setFeedback(`Status ${b.bookingCode} diperbarui ke ${STATUS_LABELS[next].label}.`);
                        }}
                        className="min-h-[38px] px-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                      >
                        <option value="confirmed">Dikonfirmasi</option>
                        <option value="en_route">Sedang Diantar</option>
                        <option value="active">Sedang Disewa</option>
                        <option value="completed">Selesai</option>
                        <option value="cancelled">Dibatalkan</option>
                      </select>

                      {b.hasIdCard && (
                        <button
                          type="button"
                          onClick={() => void handleViewKtp(b)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Lihat KTP
                        </button>
                      )}

                      <a
                        href={buildWhatsappUrl(
                          b.customerPhone,
                          `Halo ${b.customerName}, kami dari ${partnerStore?.storeName || 'Mitra SewaKlikAja'} terkait pesanan ${b.bookingCode} (${b.vehicleName}).`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WA Penyewa
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Commission & Store Profile */}
      {tab === 'finance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Omzet Kotor ({financeStats.count} pesanan)</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                {formatIDR(financeStats.gross)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Komisi Platform ({platformFeeRate}%)</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-amber-700 mt-1">
                -{formatIDR(financeStats.fee)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Pendapatan Bersih Mitra</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-teal-700 mt-1">
                {formatIDR(financeStats.net)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Barang Aktif</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                {myItems.filter((i) => i.status === 'available').length}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSaveStore}
            className="bg-white border border-slate-200 rounded-xl p-5 max-w-2xl space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
              <MapPin className="w-4 h-4 text-teal-700" />
              Profil Toko Mitra
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Nama Toko</span>
                <input
                  required
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full min-h-[40px] px-3 border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">WhatsApp Toko</span>
                <input
                  required
                  type="tel"
                  value={storeWa}
                  onChange={(e) => setStoreWa(e.target.value)}
                  className="w-full min-h-[40px] px-3 font-mono border border-slate-200 rounded-lg"
                />
              </label>
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Deskripsi Toko</span>
                <textarea
                  rows={2}
                  value={storeDesc}
                  onChange={(e) => setStoreDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </label>
              <LocationMapPicker
                lat={storeLat}
                lng={storeLng}
                locationLabel={storeLabel}
                onChangeCoords={(la, ln) => {
                  setStoreLat(la);
                  setStoreLng(ln);
                }}
                onChangeLabel={setStoreLabel}
              />
            </div>
            <button
              type="submit"
              disabled={savingStore}
              className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {savingStore && <Loader2 className="w-4 h-4 animate-spin" />}
              Simpan Profil Toko
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-5 max-w-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-700" />
                Syarat &amp; Kebijakan Mitra
              </h3>
              <p className="text-xs text-slate-600 tabular-nums">
                {partnerStore?.termsVersion
                  ? `Disetujui: Versi ${partnerStore.termsVersion}${
                      partnerStore.termsAcceptedAt
                        ? ` · ${formatDateTime(partnerStore.termsAcceptedAt)}`
                        : ''
                    }`
                  : `Berlaku Versi ${PARTNER_TERMS_VERSION} (ketentuan komisi, legalitas STNK, larangan barang ilegal, sengketa, dan sanksi)`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTermsModal(true)}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Baca Syarat &amp; Kebijakan
            </button>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {showItemModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Edit Barang Mitra' : 'Tambah Barang Baru'}
        >
          <form
            noValidate
            onSubmit={handleSaveItem}
            className="bg-white w-full sm:max-w-2xl max-h-[82vh] sm:max-h-[88vh] rounded-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingItem ? 'Edit Barang Mitra' : 'Tambah Barang Baru (Langsung Tayang)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                aria-label="Tutup form barang"
                className="w-9 h-9 flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-5 space-y-5">

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Nama Barang / Alat</span>
                <input
                  required
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="w-full min-h-[40px] px-3 border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Merek</span>
                <input
                  required
                  type="text"
                  value={itemBrand}
                  onChange={(e) => setItemBrand(e.target.value)}
                  className="w-full min-h-[40px] px-3 border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  {CAR_CATEGORIES.includes(itemCategory) || MOTORCYCLE_CATEGORIES.includes(itemCategory)
                    ? 'Plat Nomor / Kode'
                    : 'Kode / SKU'}
                </span>
                <input
                  required
                  type="text"
                  value={itemSku}
                  onChange={(e) => setItemSku(e.target.value)}
                  placeholder={
                    CAR_CATEGORIES.includes(itemCategory) || MOTORCYCLE_CATEGORIES.includes(itemCategory)
                      ? 'Contoh: DB 1234 AA'
                      : 'Contoh: MTR-001'
                  }
                  className="w-full min-h-[40px] px-3 font-mono border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Kategori</span>
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as VehicleCategory)}
                  className="w-full min-h-[40px] px-3 border border-slate-200 rounded-lg bg-white"
                >
                  <optgroup label="Alat & Barang">
                    {ITEM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Kendaraan · Mobil">
                    {CAR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Kendaraan · Motor">
                    {MOTORCYCLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Kondisi</span>
                <select
                  value={itemCondition}
                  onChange={(e) => setItemCondition(e.target.value as ItemCondition)}
                  className="w-full min-h-[40px] px-3 border border-slate-200 rounded-lg bg-white"
                >
                  {ITEM_CONDITIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Stok Unit</span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={itemStock}
                  onChange={(e) => setItemStock(sanitizeDigitsInput(e.target.value).slice(0, 3))}
                  placeholder="1"
                  className="w-full min-h-[40px] px-3 tabular-nums border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Tarif Sewa / Hari (Rp)</span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={itemRate}
                  onChange={(e) => setItemRate(sanitizeDigitsInput(e.target.value).slice(0, 9))}
                  placeholder="Contoh: 200000"
                  className="w-full min-h-[40px] px-3 font-mono tabular-nums border border-slate-200 rounded-lg"
                />
                <span className="block text-[11px] font-medium text-teal-700 tabular-nums mt-1">
                  {parseRupiahInput(itemRate) > 0
                    ? `${formatIDR(parseRupiahInput(itemRate))} / hari`
                    : 'Masukkan angka tanpa spasi (bebas nominal)'}
                </span>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Biaya Antar (Rp)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={itemDeliveryFee}
                  onChange={(e) => setItemDeliveryFee(sanitizeDigitsInput(e.target.value).slice(0, 8))}
                  placeholder="0"
                  className="w-full min-h-[40px] px-3 font-mono tabular-nums border border-slate-200 rounded-lg"
                />
                <span className="block text-[11px] text-slate-500 tabular-nums mt-1">
                  {parseRupiahInput(itemDeliveryFee) > 0
                    ? formatIDR(parseRupiahInput(itemDeliveryFee))
                    : 'Gratis antar (Rp 0)'}
                </span>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Deposit Jaminan (Rp)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={itemDeposit}
                  onChange={(e) => setItemDeposit(sanitizeDigitsInput(e.target.value).slice(0, 9))}
                  placeholder="0"
                  className="w-full min-h-[40px] px-3 font-mono tabular-nums border border-slate-200 rounded-lg"
                />
                <span className="block text-[11px] text-slate-500 tabular-nums mt-1">
                  {parseRupiahInput(itemDeposit) > 0
                    ? formatIDR(parseRupiahInput(itemDeposit))
                    : 'Tanpa deposit (Rp 0)'}
                </span>
              </label>
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Deskripsi &amp; Kelengkapan</span>
                <textarea
                  rows={2}
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </label>
              <LocationMapPicker
                lat={itemLocationLat}
                lng={itemLocationLng}
                locationLabel={itemLocationLabel}
                onChangeCoords={(la, ln) => {
                  setItemLocationLat(la);
                  setItemLocationLng(ln);
                }}
                onChangeLabel={setItemLocationLabel}
              />
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-200">
              <p className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4 text-teal-700" />
                Foto Barang (maks. 4 foto dari kamera / galeri ponsel)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {['Foto 1 · Utama', 'Foto 2 · Detail', 'Foto 3 · Kelengkapan', 'Foto 4 · Tambahan'].map(
                  (label, idx) => {
                    const url = itemPhotos[idx] || '';
                    const isBusy = uploadingSlot === idx;
                    return (
                      <div key={label} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                          <span>{label}</span>
                          {url && (
                            <button
                              type="button"
                              onClick={() =>
                                setItemPhotos((p) => p.map((v, i) => (i === idx ? '' : v)))
                              }
                              className="text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="aspect-[16/10] rounded bg-white border border-slate-200 overflow-hidden flex items-center justify-center relative">
                          {isBusy ? (
                            <span className="text-xs text-teal-700">Mengompres...</span>
                          ) : url ? (
                            <>
                              <VehicleImage src={url} alt={label} className="w-full h-full object-cover" fallbackLabel={label} />
                              {itemPhotoSizes[idx] && (
                                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-[10px] text-white tabular-nums">
                                  {itemPhotoSizes[idx]} KB
                                </span>
                              )}
                            </>
                          ) : (
                            <ImagePlus className="w-5 h-5 text-slate-300" />
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="min-h-[36px] inline-flex items-center justify-center gap-1 text-xs font-semibold text-teal-800 bg-white border border-teal-700 rounded cursor-pointer">
                            <Camera className="w-3.5 h-3.5" />
                            Foto
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handlePickPhoto(idx, f);
                              }}
                            />
                          </label>
                          <label className="min-h-[36px] inline-flex items-center justify-center gap-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            Galeri
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handlePickPhoto(idx, f);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
            </div>

            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
              {itemFormError && (
                <p
                  role="alert"
                  className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                >
                  {itemFormError}
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {savingItem && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingItem ? 'Simpan Perubahan' : 'Tayangkan Barang'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* KTP Viewer Modal */}
      {ktpModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Dokumen Jaminan Penyewa"
        >
          <div className="bg-white w-full max-w-md max-h-[82vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl sm:rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Dokumen Jaminan ({ktpModal.type || 'KTP'})
                </h3>
                <p className="text-xs text-slate-500">
                  {ktpModal.customerName} · {ktpModal.bookingCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKtpModal(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {ktpModal.loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
                Memuat dokumen privat...
              </div>
            ) : ktpModal.error ? (
              <p className="text-sm text-slate-600 text-center py-6">{ktpModal.error}</p>
            ) : (
              <img
                src={ktpModal.image}
                alt={`Dokumen ${ktpModal.type}`}
                className="w-full rounded-lg border border-slate-200 object-contain max-h-80 bg-slate-50"
              />
            )}
          </div>
        </div>
      )}

      {showTermsModal && (
        <PartnerTermsModal
          platformFeeRate={platformFeeRate}
          onClose={() => setShowTermsModal(false)}
        />
      )}
    </div>
  );
};
