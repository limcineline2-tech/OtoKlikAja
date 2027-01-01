import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Camera,
  CheckCircle2,
  Clock,
  Database,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Percent,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { VehicleImage } from './VehicleImage';
import { LocationMapPicker } from './LocationMapPicker';
import {
  Booking,
  BookingStatus,
  CAR_CATEGORIES,
  Expense,
  ExpenseCategory,
  IdCardType,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ItemCondition,
  MOTORCYCLE_CATEGORIES,
  PartnerStore,
  PartnerStoreStatus,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  STATUS_LABELS,
  Vehicle,
  VEHICLE_STATUS_LABELS,
  VehicleCategory,
  VehicleStatus,
  WhatsappLog,
} from '../types';
import {
  DEFAULT_DRIVERS,
  MANADO_DEFAULT_ROUTE,
} from '../data/fleetData';
import {
  downloadCSV,
  formatDateTime,
  formatIDR,
  formatShortDate,
  getTodayISO,
  parseRupiahInput,
  sanitizeDigitsInput,
  sanitizeId,
} from '../utils/format';
import { buildWhatsappUrl, WHATSAPP_TYPE_LABELS } from '../utils/whatsapp';
import { compressImageFile, MAX_IMAGE_DATA_LENGTH } from '../utils/imageUpload';
import {
  addExpense,
  adminSetPartnerStatus,
  adminUpdateBookingAndNotify,
  adminUpdatePlatformFeeRate,
  deleteExpense,
  fetchBookingKtp,
  fetchPartnerKtp,
  removeVehicle,
  seedInitialFleetAndExpenses,
  setVehicleStatus,
  updateVehicleRates,
  upsertVehicle,
} from '../services/firestoreService';

interface AdminViewProps {
  isAdmin: boolean;
  userSignedIn: boolean;
  userEmail: string | null;
  adminUid: string | null;
  vehicles: Vehicle[];
  bookings: Booking[];
  whatsappLogs: WhatsappLog[];
  expenses: Expense[];
  partners: PartnerStore[];
  platformFeeRate: number;
  onSignIn: () => void;
  onRefreshVehicles: () => Promise<void>;
  onRefreshExpenses: () => Promise<void>;
  onRefreshPartners: () => Promise<void>;
  onPlatformFeeUpdated: (rate: number) => void;
  onTrackBooking: (booking: Booking) => void;
  onOpenTracking: () => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'BBM',
  'Servis',
  'Asuransi',
  'Gaji Supir',
  'Perawatan',
  'Lainnya',
];

const GALLERY_PRESETS = [
  { label: 'Kamera Kit', url: '/src/assets/images/gear_camera_kit_1798701959649.jpg' },
  { label: 'Tenda Camping', url: '/src/assets/images/gear_camping_tent_1798701957339.jpg' },
  { label: 'Sound System', url: '/src/assets/images/gear_audio_event_1798701959132.jpg' },
  { label: 'Bor & Gergaji', url: '/src/assets/images/gear_power_tools_1798701959487.jpg' },
  { label: 'Proyektor 4K', url: '/src/assets/images/gear_projector_kit_1798701959893.jpg' },
];

const DEFAULT_IMAGE_BY_CATEGORY: Partial<Record<VehicleCategory, string>> = {
  'Kamera & Studio': GALLERY_PRESETS[0].url,
  'Outdoor & Camping': GALLERY_PRESETS[1].url,
  'Audio & Event': GALLERY_PRESETS[2].url,
  'Perkakas & Proyek': GALLERY_PRESETS[3].url,
  'Elektronik & Kantor': GALLERY_PRESETS[4].url,
  'Olahraga & Hobi': GALLERY_PRESETS[1].url,
  'Perlengkapan Rumah': GALLERY_PRESETS[3].url,
};

export const AdminView: React.FC<AdminViewProps> = ({
  isAdmin,
  userSignedIn,
  userEmail,
  adminUid,
  vehicles,
  bookings,
  whatsappLogs,
  expenses,
  partners,
  platformFeeRate,
  onSignIn,
  onRefreshVehicles,
  onRefreshExpenses,
  onRefreshPartners,
  onPlatformFeeUpdated,
  onTrackBooking,
  onOpenTracking,
}) => {
  const [tab, setTab] = useState<'items' | 'bookings' | 'partners' | 'whatsapp' | 'finance'>('items');
  const [itemCategoryFilter, setItemCategoryFilter] = useState<string>('ALL');
  const [seedBusy, setSeedBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feeInput, setFeeInput] = useState(String(platformFeeRate));
  const [savingFee, setSavingFee] = useState(false);

  useEffect(() => {
    setFeeInput(String(platformFeeRate));
  }, [platformFeeRate]);
  const [ktpModal, setKtpModal] = useState<{
    bookingCode: string;
    customerName: string;
    loading: boolean;
    image?: string;
    type?: IdCardType;
    error?: string;
  } | null>(null);

  // Partner verification queue state
  const [partnerStatusFilter, setPartnerStatusFilter] = useState<'ALL' | PartnerStoreStatus>('ALL');
  const [partnerKtpModal, setPartnerKtpModal] = useState<{
    storeName: string;
    whatsappPhone: string;
    loading: boolean;
    image?: string;
    type?: IdCardType;
    error?: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PartnerStore | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectBusy, setRejectBusy] = useState(false);

  const pendingPartnersCount = useMemo(
    () => partners.filter((p) => p.status === 'pending').length,
    [partners]
  );

  const filteredPartners = useMemo(() => {
    const base =
      partnerStatusFilter === 'ALL'
        ? partners
        : partners.filter((p) => p.status === partnerStatusFilter);
    const order: Record<PartnerStoreStatus, number> = {
      pending: 0,
      rejected: 1,
      active: 2,
      suspended: 3,
    };
    return [...base].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  }, [partners, partnerStatusFilter]);

  // Add item modal state
  const [showItemModal, setShowItemModal] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemBrand, setItemBrand] = useState('');
  const [itemSku, setItemSku] = useState('OKA-001');
  const [itemCategory, setItemCategory] = useState<VehicleCategory>('Kamera & Studio');
  const [itemCondition, setItemCondition] = useState<ItemCondition>('Sangat Baik');
  const [itemStock, setItemStock] = useState('1');
  const [itemOwnerName, setItemOwnerName] = useState('SewaKlikAja Manado');
  const [itemLocationLabel, setItemLocationLabel] = useState(MANADO_DEFAULT_ROUTE.pickup.label);
  const [itemLocationLat, setItemLocationLat] = useState(MANADO_DEFAULT_ROUTE.pickup.lat);
  const [itemLocationLng, setItemLocationLng] = useState(MANADO_DEFAULT_ROUTE.pickup.lng);
  const [itemRate, setItemRate] = useState('150000');
  const [itemDeliveryFee, setItemDeliveryFee] = useState('25000');
  const [itemDeposit, setItemDeposit] = useState('200000');
  const [itemDesc, setItemDesc] = useState('Unit bersih, terawat, dan siap pakai lengkap dengan aksesoris utama.');
  const [itemPhotos, setItemPhotos] = useState<string[]>(['', '', '', '']);
  const [itemPhotoSizes, setItemPhotoSizes] = useState<(number | null)[]>([null, null, null, null]);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [activePhotoSlot, setActivePhotoSlot] = useState(0);
  const [itemFormError, setItemFormError] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  const filteredAdminItems = useMemo(() => {
    if (itemCategoryFilter === 'ALL') return vehicles;
    return vehicles.filter((v) => v.category === itemCategoryFilter);
  }, [vehicles, itemCategoryFilter]);

  const openAddItemModal = () => {
    setItemName('');
    setItemBrand('');
    setItemSku(`OKA-${String(Date.now()).slice(-4)}`);
    setItemCategory('Kamera & Studio');
    setItemCondition('Sangat Baik');
    setItemStock('1');
    setItemOwnerName('SewaKlikAja Manado');
    setItemRate('150000');
    setItemDeliveryFee('25000');
    setItemDeposit('200000');
    setItemDesc('Unit bersih, terawat, dan siap pakai lengkap dengan aksesoris utama.');
    setItemPhotos([GALLERY_PRESETS[0].url, '', '', '']);
    setItemPhotoSizes([null, null, null, null]);
    setUploadingSlot(null);
    setActivePhotoSlot(0);
    setItemFormError('');
    setItemLocationLabel(MANADO_DEFAULT_ROUTE.pickup.label);
    setItemLocationLat(MANADO_DEFAULT_ROUTE.pickup.lat);
    setItemLocationLng(MANADO_DEFAULT_ROUTE.pickup.lng);
    setShowItemModal(true);
  };

  // Edit rate modal state
  const [editingRateItem, setEditingRateItem] = useState<Vehicle | null>(null);
  const [editDailyRate, setEditDailyRate] = useState('');
  const [editDeliveryFee, setEditDeliveryFee] = useState('');
  const [editRateError, setEditRateError] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  // Expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Perawatan');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(getTodayISO());
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  // Computed Automated Financial Metrics
  const financeStats = useMemo(() => {
    const paidBookings = bookings.filter(
      (b) => b.paymentStatus === 'paid' && b.status !== 'cancelled'
    );
    const grossRevenue = paidBookings.reduce((sum, b) => sum + b.totalAmount, 0);
    const totalCommission = paidBookings.reduce((sum, b) => sum + (b.platformFee ?? 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossRevenue - totalExpenses;
    const rentedCount = vehicles.filter((v) => v.status === 'rented').length;
    const occupancyPct =
      vehicles.length > 0 ? Math.round((rentedCount / vehicles.length) * 100) : 0;

    const byPayment: Record<string, { method: string; count: number; total: number }> = {};
    paidBookings.forEach((b) => {
      if (!byPayment[b.paymentMethod]) {
        byPayment[b.paymentMethod] = {
          method: PAYMENT_METHOD_LABELS[b.paymentMethod as PaymentMethod]?.label || b.paymentMethod,
          count: 0,
          total: 0,
        };
      }
      byPayment[b.paymentMethod].count += 1;
      byPayment[b.paymentMethod].total += b.totalAmount;
    });

    const chartData = [
      { label: 'Pendapatan', nilai: Math.round(grossRevenue / 1000) },
      { label: 'Komisi', nilai: Math.round(totalCommission / 1000) },
      { label: 'Pengeluaran', nilai: Math.round(totalExpenses / 1000) },
      { label: 'Laba Bersih', nilai: Math.round(Math.max(0, netProfit) / 1000) },
    ];

    return {
      grossRevenue,
      totalCommission,
      totalExpenses,
      netProfit,
      occupancyPct,
      paidCount: paidBookings.length,
      paymentRows: Object.values(byPayment).sort((a, b) => b.total - a.total),
      chartData,
    };
  }, [bookings, expenses, vehicles]);

  if (!userSignedIn || !isAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 mb-2">
          Panel Administrator SewaKlikAja
        </h1>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
          {userSignedIn
            ? `Akun ${userEmail || ''} bukan administrator terdaftar. Masuk menggunakan akun administrator untuk mengelola katalog barang, pesanan, log WhatsApp, dan laporan keuangan.`
            : 'Masuk dengan akun Google administrator untuk mengelola katalog alat & barang, menugaskan kurir, memantau notifikasi WhatsApp, dan mengunduh laporan keuangan otomatis.'}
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

  const handleSeed = async () => {
    if (!adminUid) return;
    setSeedBusy(true);
    setFeedback('');
    try {
      const res = await seedInitialFleetAndExpenses(adminUid);
      await Promise.all([onRefreshVehicles(), onRefreshExpenses()]);
      setFeedback(
        res.seededVehicles === 0 && res.seededExpenses === 0
          ? 'Seluruh contoh alat/barang dan biaya sudah tersedia di database.'
          : `Berhasil menambahkan ${res.seededVehicles} barang & alat serta ${res.seededExpenses} catatan biaya ke database.`
      );
    } catch {
      setFeedback('Gagal memuat data contoh. Periksa koneksi dan izin akun admin.');
    } finally {
      setSeedBusy(false);
    }
  };

  const handlePickPhoto = async (slotIdx: number, file: File | null) => {
    if (!file) return;
    setItemFormError('');
    setUploadingSlot(slotIdx);
    setActivePhotoSlot(slotIdx);
    try {
      const { dataUrl, sizeKB } = await compressImageFile(file);
      setItemPhotos((prev) => prev.map((item, i) => (i === slotIdx ? dataUrl : item)));
      setItemPhotoSizes((prev) => prev.map((item, i) => (i === slotIdx ? sizeKB : item)));
      setActivePhotoSlot(slotIdx < 3 ? slotIdx + 1 : 3);
    } catch (err) {
      setItemFormError(
        err instanceof Error ? err.message : 'Gagal memproses foto dari perangkat.'
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemName.trim().length < 2) {
      setItemFormError('Nama alat / barang minimal 2 karakter.');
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
      setItemFormError('Mohon tunggu proses kompresi foto selesai.');
      return;
    }
    setItemFormError('');

    const rawPhotos = itemPhotos.map((u) => u.trim()).filter(Boolean);
    let totalPhotoChars = 0;
    for (const url of rawPhotos) {
      const isDataImage = url.startsWith('data:image/');
      const isWebOrLocal =
        url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/');
      if (!isDataImage && !isWebOrLocal) {
        setItemFormError('Format foto tidak valid. Ambil foto dari kamera, pilih dari galeri, atau pilih dari galeri studio.');
        return;
      }
      if (url.length > MAX_IMAGE_DATA_LENGTH) {
        setItemFormError('Ukuran salah satu foto terlalu besar. Mohon unggah ulang foto tersebut.');
        return;
      }
      totalPhotoChars += url.length;
    }
    if (totalPhotoChars > 760_000) {
      setItemFormError('Total ukuran 4 foto terlalu besar untuk disimpan. Kurangi jumlah foto atau unggah ulang.');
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
      const primaryImage =
        uniquePhotos[0] || DEFAULT_IMAGE_BY_CATEGORY[itemCategory] || GALLERY_PRESETS[0].url;
      const finalGallery = uniquePhotos.length > 0 ? uniquePhotos : [primaryImage];

      const id = sanitizeId(
        `item-${itemName.toLowerCase().replace(/\s+/g, '-')}-${Date.now().toString().slice(-4)}`
      );
      await upsertVehicle(
        {
          id,
          name: itemName,
          brand: itemBrand.trim() || 'Umum',
          category: itemCategory,
          city: 'Jakarta',
          locationLabel:
            itemLocationLabel.trim() ||
            `${itemLocationLat.toFixed(5)}, ${itemLocationLng.toFixed(5)}`,
          locationLat: itemLocationLat,
          locationLng: itemLocationLng,
          condition: itemCondition,
          stock: parsedStock,
          deposit: parsedDeposit,
          ownerName: itemOwnerName.trim() || 'SewaKlikAja Manado',
          transmission: 'Otomatis',
          seats: 1,
          luggage: 1,
          fuel: 'Listrik',
          year: 2026,
          plateNumber: itemSku.trim() || 'OKA-ITEM',
          dailyRate: parsedRate,
          driverFeePerDay: parsedDelivery,
          status: 'available',
          imageUrl: primaryImage,
          imageUrls: finalGallery,
          description: itemDesc,
          features: [itemCondition, 'Dicek sebelum sewa', 'Siap antar/ambil'],
          rating: 5.0,
          totalTrips: 0,
        },
        true
      );
      await onRefreshVehicles();
      setShowItemModal(false);
      setItemName('');
      setTab('items');
      setFeedback(`Barang baru berhasil ditambahkan dengan ${finalGallery.length} foto.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan barang baru.';
      setItemFormError(msg.startsWith('{') ? 'Izin database ditolak. Pastikan akun admin terverifikasi.' : msg);
    } finally {
      setSavingItem(false);
    }
  };

  const openEditRate = (item: Vehicle) => {
    setEditingRateItem(item);
    setEditDailyRate(String(item.dailyRate));
    setEditDeliveryFee(String(item.driverFeePerDay));
    setEditRateError('');
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRateItem) return;
    const nextDaily = parseRupiahInput(editDailyRate);
    const nextDelivery = parseRupiahInput(editDeliveryFee);
    if (!Number.isFinite(nextDaily) || nextDaily <= 0 || nextDaily > 100000000) {
      setEditRateError('Masukkan tarif sewa per hari yang valid (Rp 1 – Rp 100.000.000).');
      return;
    }
    if (!Number.isFinite(nextDelivery) || nextDelivery < 0 || nextDelivery > 20000000) {
      setEditRateError('Masukkan biaya antar yang valid (Rp 0 – Rp 20.000.000).');
      return;
    }
    setSavingRate(true);
    setEditRateError('');
    try {
      await updateVehicleRates(editingRateItem, nextDaily, nextDelivery);
      await onRefreshVehicles();
      setFeedback(
        `Tarif ${editingRateItem.name} diperbarui menjadi ${formatIDR(nextDaily)}/hari (antar ${formatIDR(nextDelivery)}).`
      );
      setEditingRateItem(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui tarif barang.';
      setEditRateError(msg.startsWith('{') ? 'Gagal menyimpan ke database. Pastikan akun admin terverifikasi.' : msg);
    } finally {
      setSavingRate(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(expAmount);
    if (!expTitle.trim() || !amountNum || amountNum <= 0) return;
    setSavingExp(true);
    try {
      await addExpense({
        title: expTitle,
        category: expCategory,
        amount: amountNum,
        date: expDate,
        vehicleId: vehicles[0]?.id || '',
        vehicleName: vehicles[0]?.name || 'Operasional Umum',
        notes: expNotes || '-',
      });
      await onRefreshExpenses();
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
      setFeedback('Biaya operasional berhasil dicatat ke laporan keuangan.');
    } finally {
      setSavingExp(false);
    }
  };

  const getBookingCustomerName = (b: Booking): string => {
    const direct = b.customerName?.trim();
    if (direct) return direct;
    const fromLog = whatsappLogs.find(
      (w) => w.bookingId === b.id && w.recipientName?.trim()
    )?.recipientName?.trim();
    if (fromLog) return fromLog;
    const email = b.customerEmail?.trim();
    if (email) return email;
    return 'Tanpa Nama';
  };

  const handleViewKtp = async (b: Booking) => {
    setKtpModal({
      bookingCode: b.bookingCode,
      customerName: getBookingCustomerName(b),
      loading: true,
    });
    try {
      const res = await fetchBookingKtp(b.id);
      if (!res) {
        setKtpModal({
          bookingCode: b.bookingCode,
          customerName: getBookingCustomerName(b),
          loading: false,
          error: 'Penyewa tidak melampirkan foto jaminan pada pesanan ini.',
        });
      } else {
        setKtpModal({
          bookingCode: b.bookingCode,
          customerName: getBookingCustomerName(b),
          loading: false,
          image: res.idCardImage,
          type: res.idCardType,
        });
      }
    } catch {
      setKtpModal({
        bookingCode: b.bookingCode,
        customerName: getBookingCustomerName(b),
        loading: false,
        error: 'Gagal memuat dokumen jaminan.',
      });
    }
  };

  const handleViewPartnerKtp = async (p: PartnerStore) => {
    setPartnerKtpModal({
      storeName: p.storeName,
      whatsappPhone: p.whatsappPhone,
      loading: true,
    });
    try {
      const res = await fetchPartnerKtp(p.uid);
      if (!res) {
        setPartnerKtpModal({
          storeName: p.storeName,
          whatsappPhone: p.whatsappPhone,
          loading: false,
          error: 'Mitra ini belum mengunggah foto KTP (mungkin akun mitra lama sebelum kewajiban verifikasi).',
        });
      } else {
        setPartnerKtpModal({
          storeName: p.storeName,
          whatsappPhone: p.whatsappPhone,
          loading: false,
          image: res.idCardImage,
          type: res.idCardType,
        });
      }
    } catch {
      setPartnerKtpModal({
        storeName: p.storeName,
        whatsappPhone: p.whatsappPhone,
        loading: false,
        error: 'Gagal memuat foto KTP mitra. Periksa izin akun admin.',
      });
    }
  };

  const handleConfirmRejectPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const cleanReason =
      rejectReason.trim() ||
      'Foto identitas kurang jelas atau belum sesuai. Mohon unggah ulang foto KTP yang terbaca jelas.';
    setRejectBusy(true);
    try {
      await adminSetPartnerStatus(rejectTarget.uid, 'rejected', {
        rejectionReason: cleanReason,
        adminUid,
      });
      await onRefreshPartners();
      setFeedback(`Pendaftaran ${rejectTarget.storeName} ditolak dengan alasan tercatat.`);
      setRejectTarget(null);
      setRejectReason('');
    } finally {
      setRejectBusy(false);
    }
  };

  const handleSaveFeeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(feeInput);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 50) {
      setFeedback('Persentase komisi harus antara 0% sampai 50%.');
      return;
    }
    setSavingFee(true);
    try {
      await adminUpdatePlatformFeeRate(parsed);
      onPlatformFeeUpdated(Number(parsed.toFixed(1)));
      setFeedback(`Komisi platform diperbarui menjadi ${parsed.toFixed(1)}% untuk transaksi berikutnya.`);
    } finally {
      setSavingFee(false);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Tipe',
      'Tanggal',
      'Referensi/Judul',
      'Pemesan',
      'Barang/Alat',
      'Metode/Status',
      'Nominal (IDR)',
      'Komisi Platform (IDR)',
      'Hak Mitra (IDR)',
    ];
    const incomeRows = bookings
      .filter((b) => b.status !== 'cancelled')
      .map((b) => [
        'Pendapatan',
        b.startDate,
        b.bookingCode,
        getBookingCustomerName(b),
        b.vehicleName,
        PAYMENT_METHOD_LABELS[b.paymentMethod]?.label || b.paymentMethod,
        b.totalAmount,
        b.platformFee ?? 0,
        b.partnerPayout ?? Math.max(0, b.basePrice + b.driverFee - (b.platformFee ?? 0)),
      ]);
    const expenseRows = expenses.map((e) => [
      'Pengeluaran',
      e.date,
      e.title,
      '-',
      e.category,
      e.vehicleName,
      -e.amount,
      0,
      0,
    ]);
    downloadCSV('Laporan-Keuangan-SewaKlikAja.csv', headers, [...incomeRows, ...expenseRows]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Manajemen Admin
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola katalog barang &amp; alat, pesanan masuk, notifikasi WhatsApp, dan laporan keuangan otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenTracking}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-teal-400" />
            Lacak Pengantaran
          </button>
          <button
            type="button"
            disabled={seedBusy}
            onClick={handleSeed}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-60"
          >
            <Database className="w-4 h-4 text-teal-700" />
            {seedBusy ? 'Menyimpan...' : 'Muat Data Contoh'}
          </button>
          <button
            type="button"
            onClick={openAddItemModal}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Barang
          </button>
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

      {/* Admin Sub Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'items', label: `Barang & Alat (${vehicles.length})` },
            { id: 'bookings', label: `Pesanan (${bookings.length})` },
            {
              id: 'partners',
              label:
                pendingPartnersCount > 0
                  ? `Mitra (${partners.length} · ${pendingPartnersCount} menunggu)`
                  : `Mitra (${partners.length})`,
            },
            { id: 'whatsapp', label: `WhatsApp (${whatsappLogs.length})` },
            { id: 'finance', label: 'Laporan Keuangan' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[40px] px-4 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
              tab === item.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Marketplace Items Management */}
      {tab === 'items' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3.5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar Alat &amp; Barang Sewa
              </h2>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                {filteredAdminItems.length} item ·{' '}
                {filteredAdminItems.filter((v) => v.status === 'available').length} tersedia ·{' '}
                {filteredAdminItems.filter((v) => v.status === 'rented').length} sedang disewa ·{' '}
                {filteredAdminItems.filter((v) => v.status === 'maintenance').length} perawatan
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={itemCategoryFilter}
                onChange={(e) => setItemCategoryFilter(e.target.value)}
                aria-label="Filter kategori barang"
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="ALL">Semua Kategori</option>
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
              <button
                type="button"
                onClick={openAddItemModal}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Barang
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredAdminItems.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Belum ada barang atau alat pada filter ini.
                </p>
                <button
                  type="button"
                  onClick={openAddItemModal}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Barang Pertama
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Alat / Barang</th>
                      <th className="px-4 py-3">Lokasi Titik</th>
                      <th className="px-4 py-3">Kode / SKU</th>
                      <th className="px-4 py-3 text-right">Stok</th>
                      <th className="px-4 py-3 text-right">Tarif/Hari</th>
                      <th className="px-4 py-3 text-right">Biaya Antar</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAdminItems.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 min-w-[200px]">
                          <p className="font-semibold text-slate-900">{v.name}</p>
                          <p className="text-xs text-slate-500">
                            {v.brand} · {v.category} · {v.condition || 'Sangat Baik'}
                            {v.ownerName ? ` · ${v.ownerName}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 max-w-[200px]">
                          {typeof v.locationLat === 'number' && typeof v.locationLng === 'number' ? (
                            <a
                              href={`https://www.google.com/maps?q=${v.locationLat},${v.locationLng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-start gap-1 text-teal-700 hover:underline"
                            >
                              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span className="truncate">
                                {v.locationLabel || `${v.locationLat.toFixed(4)}, ${v.locationLng.toFixed(4)}`}
                              </span>
                            </a>
                          ) : (
                            <span>{v.locationLabel || 'Manado & Sekitarnya'}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {v.plateNumber}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-slate-700">
                          {v.stock ?? 1}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatIDR(v.dailyRate)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs tabular-nums text-slate-600 whitespace-nowrap">
                          {formatIDR(v.driverFeePerDay)}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={v.status}
                            onChange={async (e) => {
                              await setVehicleStatus(v, e.target.value as VehicleStatus);
                              await onRefreshVehicles();
                            }}
                            aria-label={`Status ${v.name}`}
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
                              onClick={() => openEditRate(v)}
                              title={`Ubah tarif ${v.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Ubah Tarif
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await removeVehicle(v.id);
                                await onRefreshVehicles();
                              }}
                              title="Hapus barang"
                              className="p-2 text-slate-400 hover:text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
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
        </div>
      )}

      {/* TAB 2: Bookings & Delivery Assignment */}
      {tab === 'bookings' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {bookings.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              Belum ada pesanan masuk dari penyewa.
            </div>
          ) : (
            <>
              {/* Mobile card layout so Nama Pemesan is always clearly visible */}
              <div className="md:hidden divide-y divide-slate-100">
                {bookings.map((b) => {
                  const customerDisplay = getBookingCustomerName(b);
                  return (
                    <div key={b.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-500">Nama Pemesan</p>
                          <p className="text-base font-bold text-slate-900 break-words">
                            {customerDisplay}
                          </p>
                          {b.customerPhone && (
                            <p className="text-xs text-slate-600 font-mono mt-0.5">
                              {b.customerPhone}
                            </p>
                          )}
                          {b.customerEmail && (
                            <p className="text-[11px] text-slate-500 truncate">
                              {b.customerEmail}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-xs font-semibold text-slate-900">
                            {b.bookingCode}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {formatShortDate(b.startDate)}
                          </p>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1 bg-slate-50 rounded-lg p-3">
                        <p className="font-semibold text-slate-900">
                          {b.vehicleName}{' '}
                          <span className="font-normal text-slate-500">
                            · {b.withDriver ? `Kurir: ${b.driverName}` : 'Ambil Sendiri'}
                          </span>
                        </p>
                        <p>
                          <span className="font-medium text-slate-700">Alamat:</span>{' '}
                          {b.pickupLocation || '-'}
                        </p>
                        <p>
                          <span className="font-medium text-slate-700">Catatan:</span>{' '}
                          {b.dropoffLocation || '-'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <p className="text-sm font-bold tabular-nums text-slate-900">
                          {formatIDR(b.totalAmount)}
                        </p>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <select
                            value={b.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value as BookingStatus;
                              const driver = DEFAULT_DRIVERS[0];
                              await adminUpdateBookingAndNotify(
                                b,
                                nextStatus,
                                b.withDriver ? b.driverName || driver.name : 'Ambil Sendiri',
                                b.withDriver ? b.driverPhone || driver.phone : '-'
                              );
                              setFeedback(`Status ${b.bookingCode} diperbarui ke ${STATUS_LABELS[nextStatus].label} & notifikasi WA dicatat.`);
                            }}
                            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              KTP
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onTrackBooking(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            GPS
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table layout */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Kode</th>
                      <th className="px-4 py-3 whitespace-nowrap">Nama Pemesan</th>
                      <th className="px-4 py-3">Barang &amp; Alamat</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Total</th>
                      <th className="px-4 py-3 whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Lacak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => {
                      const customerDisplay = getBookingCustomerName(b);
                      return (
                        <tr key={b.id} className="hover:bg-slate-50/70 align-top">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-mono text-xs font-semibold text-slate-900">
                              {b.bookingCode}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {formatShortDate(b.startDate)}
                            </p>
                          </td>
                          <td className="px-4 py-3 min-w-[200px]">
                            <p className="font-semibold text-slate-900 break-words">
                              {customerDisplay}
                            </p>
                            <p className="text-xs text-slate-600 font-mono mt-0.5">
                              {b.customerPhone || '-'}
                            </p>
                            {b.customerEmail && (
                              <p className="text-[11px] text-slate-500 truncate max-w-[220px]">
                                {b.customerEmail}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 min-w-[220px]">
                            <p className="font-medium text-slate-900">{b.vehicleName}</p>
                            <p className="text-xs text-slate-500">
                              {b.withDriver ? `Kurir: ${b.driverName}` : 'Ambil Sendiri'}
                            </p>
                            <p className="text-xs text-slate-600 mt-1 max-w-xs">
                              <span className="font-medium text-slate-700">Alamat:</span>{' '}
                              {b.pickupLocation || '-'}
                            </p>
                            <p className="text-xs text-slate-500 max-w-xs">
                              <span className="font-medium text-slate-700">Catatan:</span>{' '}
                              {b.dropoffLocation || '-'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                            <p>{formatIDR(b.totalAmount)}</p>
                            {typeof b.platformFee === 'number' && (
                              <p className="text-[11px] font-normal text-teal-700">
                                Komisi {formatIDR(b.platformFee)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={b.status}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as BookingStatus;
                                const driver = DEFAULT_DRIVERS[0];
                                await adminUpdateBookingAndNotify(
                                  b,
                                  nextStatus,
                                  b.withDriver ? b.driverName || driver.name : 'Ambil Sendiri',
                                  b.withDriver ? b.driverPhone || driver.phone : '-'
                                );
                                setFeedback(`Status ${b.bookingCode} diperbarui ke ${STATUS_LABELS[nextStatus].label} & notifikasi WA dicatat.`);
                              }}
                              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5"
                            >
                              <option value="confirmed">Dikonfirmasi</option>
                              <option value="en_route">Sedang Diantar</option>
                              <option value="active">Sedang Disewa</option>
                              <option value="completed">Selesai</option>
                              <option value="cancelled">Dibatalkan</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {b.hasIdCard && (
                                <button
                                  type="button"
                                  onClick={() => void handleViewKtp(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  KTP
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onTrackBooking(b)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                GPS
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2B: Partners Verification & Directory */}
      {tab === 'partners' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'ALL', label: `Semua (${partners.length})` },
                { id: 'pending', label: `Menunggu (${partners.filter((p) => p.status === 'pending').length})` },
                { id: 'active', label: `Aktif (${partners.filter((p) => p.status === 'active').length})` },
                { id: 'rejected', label: `Ditolak (${partners.filter((p) => p.status === 'rejected').length})` },
                { id: 'suspended', label: `Ditangguhkan (${partners.filter((p) => p.status === 'suspended').length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPartnerStatusFilter(f.id)}
                className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                  partnerStatusFilter === f.id
                    ? f.id === 'pending'
                      ? 'bg-amber-600 text-white'
                      : 'bg-teal-700 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredPartners.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-600">
                Belum ada toko Mitra pada filter ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredPartners.map((p) => {
                  const itemCount = vehicles.filter((v) => v.ownerId === p.uid).length;
                  const statusMeta: Record<PartnerStoreStatus, { label: string; className: string }> = {
                    pending: { label: 'Menunggu Verifikasi', className: 'text-amber-700' },
                    active: { label: 'Aktif · Terverifikasi', className: 'text-teal-700' },
                    rejected: { label: 'Ditolak', className: 'text-red-700' },
                    suspended: { label: 'Ditangguhkan', className: 'text-red-700' },
                  };
                  const meta = statusMeta[p.status] || statusMeta.pending;
                  const waMessage =
                    p.status === 'pending'
                      ? `Halo ${p.storeName}, kami dari Admin SewaKlikAja Manado sedang meninjau verifikasi pendaftaran & KTP toko Anda.`
                      : p.status === 'rejected'
                        ? `Halo ${p.storeName}, pendaftaran mitra SewaKlikAja Anda memerlukan perbaikan KTP: ${p.rejectionReason || 'mohon unggah ulang foto KTP yang jelas.'}`
                        : `Halo ${p.storeName}, kami dari Admin SewaKlikAja Manado.`;

                  return (
                    <div
                      key={p.uid}
                      className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-base font-bold text-slate-900">{p.storeName}</p>
                          <span className={`text-xs font-semibold inline-flex items-center gap-1 ${meta.className}`}>
                            {p.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                            {p.status === 'active' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {(p.status === 'rejected' || p.status === 'suspended') && (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2 max-w-xl">
                          {p.description}
                        </p>
                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                          <span>{itemCount} barang tayang</span>
                          <span>·</span>
                          <span className="font-mono">{p.whatsappPhone}</span>
                          <span>·</span>
                          <a
                            href={`https://www.google.com/maps?q=${p.locationLat},${p.locationLng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-teal-700 hover:underline"
                          >
                            {p.locationLabel || 'Lihat Maps'}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </p>
                        {p.termsVersion && (
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            Kebijakan {p.termsVersion}
                            {p.termsAcceptedAt ? ` · Disetujui ${formatDateTime(p.termsAcceptedAt)}` : ''}
                          </p>
                        )}
                        {p.status === 'rejected' && p.rejectionReason && (
                          <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 max-w-xl">
                            Alasan penolakan: {p.rejectionReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleViewPartnerKtp(p)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Lihat KTP
                        </button>

                        {p.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminSetPartnerStatus(p.uid, 'active', { adminUid });
                                await onRefreshPartners();
                                setFeedback(`Toko ${p.storeName} disetujui dan kini aktif menayangkan barang.`);
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Setujui &amp; Aktifkan
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTarget(p);
                                setRejectReason(p.rejectionReason || '');
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Tolak
                            </button>
                          </>
                        )}

                        <a
                          href={buildWhatsappUrl(p.whatsappPhone, waMessage)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WA Mitra
                        </a>

                        <select
                          value={p.status}
                          aria-label={`Ubah status ${p.storeName}`}
                          onChange={async (e) => {
                            const next = e.target.value as PartnerStoreStatus;
                            if (next === 'rejected') {
                              setRejectTarget(p);
                              setRejectReason(p.rejectionReason || '');
                              return;
                            }
                            await adminSetPartnerStatus(p.uid, next, { adminUid });
                            await onRefreshPartners();
                            setFeedback(
                              `Status toko ${p.storeName} diubah menjadi ${statusMeta[next].label}.`
                            );
                          }}
                          className="min-h-[38px] px-2.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                        >
                          <option value="pending">Menunggu</option>
                          <option value="active">Aktif</option>
                          <option value="rejected">Tolak</option>
                          <option value="suspended">Tangguhkan</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: WhatsApp Dispatch Logs */}
      {tab === 'whatsapp' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {whatsappLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              Belum ada catatan notifikasi WhatsApp.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {whatsappLogs.map((log) => (
                <div key={log.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-semibold text-slate-900">{log.bookingCode}</span>
                      {' · '}
                      {WHATSAPP_TYPE_LABELS[log.messageType] || log.messageType}
                      {' · '}
                      {formatDateTime(log.createdAt)}
                    </p>
                    <p className="text-sm font-medium text-slate-900">
                      {log.recipientName}{' '}
                      <span className="font-mono text-xs text-slate-500">({log.recipientPhone})</span>
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2 max-w-2xl">
                      {log.messageBody}
                    </p>
                  </div>
                  <a
                    href={buildWhatsappUrl(log.recipientPhone, log.messageBody)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Kirim Ulang WA
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Automated Financial Reports */}
      {tab === 'finance' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Ringkasan Keuangan Otomatis
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                Dihitung otomatis dari {financeStats.paidCount} transaksi lunas dan {expenses.length} catatan biaya operasional.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCSV}
              className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4 text-teal-700" />
              Ekspor Laporan CSV
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Pendapatan Kotor</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {formatIDR(financeStats.grossRevenue)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Komisi Platform ({platformFeeRate}%)</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-teal-700 tabular-nums mt-1">
                {formatIDR(financeStats.totalCommission)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Biaya Operasional</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-red-700 tabular-nums mt-1">
                {formatIDR(financeStats.totalExpenses)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Laba Bersih</p>
              <p className={`font-display text-xl sm:text-2xl font-bold tabular-nums mt-1 ${financeStats.netProfit >= 0 ? 'text-teal-700' : 'text-red-700'}`}>
                {formatIDR(financeStats.netProfit)}
              </p>
            </div>
          </div>

          {/* Platform Commission Settings */}
          <form
            onSubmit={handleSaveFeeRate}
            className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-0.5">
              <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Percent className="w-4 h-4 text-teal-700" />
                Pengaturan Komisi Platform Otomatis
              </h3>
              <p className="text-xs text-slate-500">
                Potongan otomatis dari harga sewa setiap transaksi baru (0% – 50%). Transaksi lama tetap memakai tarif saat checkout.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  aria-label="Persentase komisi platform"
                  className="w-24 min-h-[40px] px-3 pr-7 text-sm font-semibold tabular-nums border border-slate-300 rounded-lg"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">%</span>
              </div>
              <button
                type="submit"
                disabled={savingFee}
                className="min-h-[40px] px-4 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer disabled:opacity-60"
              >
                {savingFee ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-4">
                Grafik Laba Rugi (dalam Ribuan Rupiah)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={financeStats.chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip formatter={(value) => formatIDR(Number(value) * 1000)} />
                    <Bar dataKey="nilai" fill="#0f766e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Rincian Metode Pembayaran
              </h3>
              {financeStats.paymentRows.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Belum ada pembayaran lunas tercatat.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {financeStats.paymentRows.map((row) => (
                    <div key={row.method} className="py-2.5 flex items-center justify-between gap-2 tabular-nums">
                      <div>
                        <p className="font-medium text-slate-900">{row.method}</p>
                        <p className="text-xs text-slate-500">{row.count} transaksi</p>
                      </div>
                      <span className="font-semibold text-slate-900">
                        {formatIDR(row.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddExpense}
              className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Catat Pengeluaran Operasional
              </h3>
              <input
                required
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Nama biaya (mis. Perawatan alat)"
                className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="min-h-[40px] px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  required
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="min-h-[40px] px-2.5 py-2 text-sm tabular-nums border border-slate-200 rounded-lg"
                />
              </div>
              <input
                required
                type="number"
                min={1000}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Nominal (Rp)"
                className="w-full min-h-[40px] px-3 py-2 text-sm tabular-nums border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                placeholder="Catatan singkat (opsional)"
                className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={savingExp}
                className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                {savingExp ? 'Menyimpan...' : 'Simpan Pengeluaran'}
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Buku Biaya Operasional
                </h3>
              </div>
              {expenses.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Belum ada catatan biaya operasional.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Tanggal</th>
                        <th className="px-4 py-2.5">Keterangan</th>
                        <th className="px-4 py-2.5">Kategori</th>
                        <th className="px-4 py-2.5 text-right">Nominal</th>
                        <th className="px-4 py-2.5 text-right">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expenses.map((exp) => (
                        <tr key={exp.id}>
                          <td className="px-4 py-2.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatShortDate(exp.date)}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-900">{exp.title}</p>
                            <p className="text-xs text-slate-500">{exp.notes}</p>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-700">{exp.category}</td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-red-700 whitespace-nowrap">
                            {formatIDR(exp.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteExpense(exp.id);
                                await onRefreshExpenses();
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Item Modal */}
      {showItemModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Alat atau Barang Sewa Baru"
        >
          <form
            noValidate
            onSubmit={handleSaveItem}
            className="bg-white w-full sm:max-w-2xl max-h-[82vh] sm:max-h-[88vh] rounded-2xl sm:rounded-xl border border-slate-200 flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Tambah Alat / Barang Sewa Baru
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
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  Nama Alat / Barang
                </span>
                <input
                  required
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Contoh: Kamera Sony A7 IV + Lensa 24-70mm"
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Merek</span>
                <input
                  required
                  type="text"
                  value={itemBrand}
                  onChange={(e) => setItemBrand(e.target.value)}
                  placeholder="Contoh: Sony, Eiger, Makita"
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Kode / SKU</span>
                <input
                  required
                  type="text"
                  value={itemSku}
                  onChange={(e) => setItemSku(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 font-mono border border-slate-200 rounded-lg"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Kategori</span>
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as VehicleCategory)}
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg bg-white"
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
                <span className="text-xs font-medium text-slate-700 block mb-1">Kondisi Barang</span>
                <select
                  value={itemCondition}
                  onChange={(e) => setItemCondition(e.target.value as ItemCondition)}
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg bg-white"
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
                  className="w-full min-h-[40px] px-3 py-2 tabular-nums border border-slate-200 rounded-lg"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Nama Pemilik / Toko</span>
                <input
                  type="text"
                  value={itemOwnerName}
                  onChange={(e) => setItemOwnerName(e.target.value)}
                  placeholder="Contoh: Studio Manado"
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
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
                  className="w-full min-h-[40px] px-3 py-2 font-mono tabular-nums border border-slate-200 rounded-lg"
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
                  className="w-full min-h-[40px] px-3 py-2 font-mono tabular-nums border border-slate-200 rounded-lg"
                />
                <span className="block text-[11px] text-slate-500 tabular-nums mt-1">
                  {parseRupiahInput(itemDeliveryFee) > 0
                    ? formatIDR(parseRupiahInput(itemDeliveryFee))
                    : 'Gratis antar (Rp 0)'}
                </span>
              </label>

              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Uang Jaminan / Deposit (Rp)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={itemDeposit}
                  onChange={(e) => setItemDeposit(sanitizeDigitsInput(e.target.value).slice(0, 9))}
                  placeholder="0"
                  className="w-full min-h-[40px] px-3 py-2 font-mono tabular-nums border border-slate-200 rounded-lg"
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
                onChangeCoords={(nextLat, nextLng) => {
                  setItemLocationLat(nextLat);
                  setItemLocationLng(nextLng);
                }}
                onChangeLabel={setItemLocationLabel}
              />
            </div>

            {/* Multi-photo gallery section */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-teal-700" />
                    Foto Barang (maks. 4 foto)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ambil foto langsung dari kamera ponsel atau pilih dari galeri. Foto utama tampil pertama di beranda.
                  </p>
                </div>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
                  {itemPhotos.filter((u) => u.trim()).length}/4 terisi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    'Foto 1 · Utama (Sampul)',
                    'Foto 2 · Detail Kondisi',
                    'Foto 3 · Kelengkapan',
                    'Foto 4 · Tambahan',
                  ] as const
                ).map((label, idx) => {
                  const url = itemPhotos[idx] || '';
                  const sizeKB = itemPhotoSizes[idx];
                  const isBusy = uploadingSlot === idx;
                  const isActive = activePhotoSlot === idx;
                  return (
                    <div
                      key={label}
                      onClick={() => setActivePhotoSlot(idx)}
                      className={`p-3 rounded-lg border transition-colors space-y-2.5 ${
                        isActive
                          ? 'border-teal-700 bg-teal-50/40'
                          : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700">
                          {label}
                        </span>
                        {url.trim() && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setItemPhotos((prev) =>
                                prev.map((item, i) => (i === idx ? '' : item))
                              );
                              setItemPhotoSizes((prev) =>
                                prev.map((item, i) => (i === idx ? null : item))
                              );
                            }}
                            aria-label={`Hapus ${label}`}
                            className="text-slate-400 hover:text-red-700 p-0.5 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="aspect-[16/10] w-full rounded-md overflow-hidden border border-slate-200 bg-white flex items-center justify-center relative">
                        {isBusy ? (
                          <p className="text-xs font-medium text-teal-700">
                            Mengompres foto...
                          </p>
                        ) : url.trim() ? (
                          <>
                            <VehicleImage
                              src={url.trim()}
                              alt={label}
                              className="w-full h-full object-cover"
                              fallbackLabel={`Foto ${idx + 1}`}
                            />
                            {sizeKB !== null && (
                              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-[10px] font-medium text-white tabular-nums">
                                {sizeKB} KB
                              </span>
                            )}
                          </>
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-slate-400">
                            <ImagePlus className="w-6 h-6" />
                            <span className="text-[11px]">Belum ada foto</span>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-teal-700 text-teal-800 bg-white hover:bg-teal-50 cursor-pointer transition-colors ${
                            isBusy ? 'opacity-60 pointer-events-none' : ''
                          }`}
                        >
                          <Camera className="w-3.5 h-3.5 shrink-0" />
                          <span>Ambil Foto</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              e.target.value = '';
                              void handlePickPhoto(idx, file);
                            }}
                          />
                        </label>
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 cursor-pointer transition-colors ${
                            isBusy ? 'opacity-60 pointer-events-none' : ''
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>Pilih Galeri</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              e.target.value = '';
                              void handlePickPhoto(idx, file);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-600">
                  Atau pilih cepat dari galeri studio untuk <span className="font-semibold text-teal-700">Foto {activePhotoSlot + 1}</span>:
                </p>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {GALLERY_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => {
                        setItemPhotos((prev) =>
                          prev.map((item, i) => (i === activePhotoSlot ? preset.url : item))
                        );
                        setItemPhotoSizes((prev) =>
                          prev.map((item, i) => (i === activePhotoSlot ? null : item))
                        );
                        setActivePhotoSlot((prev) => (prev < 3 ? prev + 1 : 3));
                      }}
                      className="group shrink-0 w-20 text-left cursor-pointer"
                    >
                      <div className="aspect-[4/3] w-full rounded-md overflow-hidden border border-slate-200 group-hover:border-teal-700 bg-slate-100">
                        <VehicleImage
                          src={preset.url}
                          alt={preset.label}
                          className="w-full h-full object-cover"
                          fallbackLabel={preset.label}
                        />
                      </div>
                      <p className="text-[10px] text-slate-600 truncate mt-1">
                        {preset.label}
                      </p>
                    </button>
                  ))}
                </div>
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
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer disabled:opacity-60"
                >
                  {savingItem ? 'Menyimpan...' : 'Simpan Barang'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit Rate Modal */}
      {editingRateItem && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ubah Tarif Barang"
        >
          <form
            noValidate
            onSubmit={handleSaveRates}
            className="bg-white w-full sm:max-w-md max-h-[82vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl sm:rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Ubah Tarif Sewa
                </h3>
                <p className="text-xs text-slate-500">
                  {editingRateItem.name} · {editingRateItem.plateNumber} ·{' '}
                  {editingRateItem.locationLabel || 'Manado & Sekitarnya'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRateItem(null)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  Tarif Sewa / Hari (Rp)
                </span>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  value={editDailyRate}
                  onChange={(e) => setEditDailyRate(sanitizeDigitsInput(e.target.value).slice(0, 9))}
                  className="w-full min-h-[44px] px-3 py-2 font-mono tabular-nums text-base font-semibold border border-slate-300 rounded-lg"
                />
                <span className="block text-xs text-teal-700 font-medium tabular-nums mt-1">
                  Tampilan harga: {formatIDR(parseRupiahInput(editDailyRate))} / hari
                </span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[-25000, 25000, 50000, 100000].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        setEditDailyRate(
                          String(Math.max(1000, parseRupiahInput(editDailyRate) + delta))
                        )
                      }
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 tabular-nums cursor-pointer"
                    >
                      {delta > 0 ? `+${delta / 1000}rb` : `${delta / 1000}rb`}
                    </button>
                  ))}
                </div>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  Biaya Antar (Rp)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editDeliveryFee}
                  onChange={(e) => setEditDeliveryFee(sanitizeDigitsInput(e.target.value).slice(0, 8))}
                  className="w-full min-h-[44px] px-3 py-2 font-mono tabular-nums text-base font-semibold border border-slate-300 rounded-lg"
                />
                <span className="block text-xs text-slate-600 tabular-nums mt-1">
                  Tampilan biaya antar: {formatIDR(parseRupiahInput(editDeliveryFee))}
                </span>
              </label>

              {editRateError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {editRateError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingRateItem(null)}
                className="min-h-[42px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingRate}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer disabled:opacity-60"
              >
                {savingRate ? 'Menyimpan...' : 'Simpan Tarif'}
              </button>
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

      {/* Partner KTP Viewer Modal */}
      {partnerKtpModal && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Foto KTP Mitra"
        >
          <div className="bg-white w-full max-w-md max-h-[82vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl sm:rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Identitas Pemilik ({partnerKtpModal.type || 'KTP'})
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {partnerKtpModal.storeName} · {partnerKtpModal.whatsappPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPartnerKtpModal(null)}
                aria-label="Tutup foto KTP mitra"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {partnerKtpModal.loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
                Memuat dokumen privat mitra...
              </div>
            ) : partnerKtpModal.error ? (
              <p className="text-sm text-slate-600 text-center py-6">{partnerKtpModal.error}</p>
            ) : (
              <img
                src={partnerKtpModal.image}
                alt={`Identitas ${partnerKtpModal.type} ${partnerKtpModal.storeName}`}
                className="w-full rounded-lg border border-slate-200 object-contain max-h-80 bg-slate-50"
              />
            )}
          </div>
        </div>
      )}

      {/* Reject Partner Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 pb-20 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tolak Pendaftaran Mitra"
        >
          <form
            onSubmit={handleConfirmRejectPartner}
            className="bg-white w-full sm:max-w-md max-h-[82vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl sm:rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Tolak Pendaftaran Mitra
                </h3>
                <p className="text-xs text-slate-500">{rejectTarget.storeName}</p>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block text-sm space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">
                Alasan penolakan (ditampilkan ke mitra agar dapat memperbaiki KTP)
              </span>
              <textarea
                required
                rows={3}
                maxLength={300}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Foto KTP buram atau terpotong. Mohon unggah ulang dengan pencahayaan jelas."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="min-h-[42px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={rejectBusy}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {rejectBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Tolak &amp; Simpan Alasan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
