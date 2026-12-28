import React, { useMemo, useState } from 'react';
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
  Database,
  Download,
  ImagePlus,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { VehicleImage } from './VehicleImage';
import { LocationMapPicker } from './LocationMapPicker';
import {
  Booking,
  BookingStatus,
  CAR_CATEGORIES,
  Expense,
  ExpenseCategory,
  FuelType,
  isMotorcycleCategory,
  MOTORCYCLE_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  STATUS_LABELS,
  TransmissionType,
  Vehicle,
  VEHICLE_STATUS_LABELS,
  VehicleCategory,
  VehicleStatus,
  WhatsappLog,
} from '../types';
import {
  DEFAULT_DRIVERS,
  DEFAULT_FLEET_CATALOG,
  MANADO_DEFAULT_ROUTE,
} from '../data/fleetData';
import {
  downloadCSV,
  formatDateTime,
  formatIDR,
  formatShortDate,
  getTodayISO,
  sanitizeId,
} from '../utils/format';
import { buildWhatsappUrl, WHATSAPP_TYPE_LABELS } from '../utils/whatsapp';
import { compressImageFile, MAX_IMAGE_DATA_LENGTH } from '../utils/imageUpload';
import {
  addExpense,
  adminUpdateBookingAndNotify,
  deleteExpense,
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
  onSignIn: () => void;
  onRefreshVehicles: () => Promise<void>;
  onRefreshExpenses: () => Promise<void>;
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

const CAR_GALLERY_PRESETS = [
  { label: 'MPV Keluarga', url: DEFAULT_FLEET_CATALOG[0].imageUrl },
  { label: 'SUV Hitam', url: DEFAULT_FLEET_CATALOG[1].imageUrl },
  { label: 'Sedan EV', url: DEFAULT_FLEET_CATALOG[2].imageUrl },
  { label: 'Hatchback', url: DEFAULT_FLEET_CATALOG[3].imageUrl },
  { label: 'Van Eksekutif', url: DEFAULT_FLEET_CATALOG[4].imageUrl },
  { label: 'SUV Putih', url: DEFAULT_FLEET_CATALOG[5].imageUrl },
];

const MOTO_GALLERY_PRESETS = [
  { label: 'Maxi Skuter', url: '/src/assets/images/moto_matic_urban_1798414006951.jpg' },
  { label: 'Motor Listrik', url: '/src/assets/images/moto_electric_white_1798414006818.jpg' },
  { label: 'Sport 250cc', url: '/src/assets/images/moto_sport_touring_1798414008340.jpg' },
];

export const AdminView: React.FC<AdminViewProps> = ({
  isAdmin,
  userSignedIn,
  userEmail,
  adminUid,
  vehicles,
  bookings,
  whatsappLogs,
  expenses,
  onSignIn,
  onRefreshVehicles,
  onRefreshExpenses,
  onTrackBooking,
  onOpenTracking,
}) => {
  const [tab, setTab] = useState<'cars' | 'motorcycles' | 'bookings' | 'whatsapp' | 'finance'>('cars');
  const [seedBusy, setSeedBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Vehicle form state
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [vehModalType, setVehModalType] = useState<'car' | 'motorcycle'>('car');
  const [vehName, setVehName] = useState('');
  const [vehBrand, setVehBrand] = useState('Toyota');
  const [vehCategory, setVehCategory] = useState<VehicleCategory>('MPV');
  const [vehLocationLabel, setVehLocationLabel] = useState(MANADO_DEFAULT_ROUTE.pickup.label);
  const [vehLocationLat, setVehLocationLat] = useState(MANADO_DEFAULT_ROUTE.pickup.lat);
  const [vehLocationLng, setVehLocationLng] = useState(MANADO_DEFAULT_ROUTE.pickup.lng);
  const [vehTransmission, setVehTransmission] = useState<TransmissionType>('Otomatis');
  const [vehFuel, setVehFuel] = useState<FuelType>('Hybrid');
  const [vehSeats, setVehSeats] = useState(7);
  const [vehPlate, setVehPlate] = useState('B 1234 LJR');
  const [vehRate, setVehRate] = useState(850000);
  const [vehDriverFee, setVehDriverFee] = useState(250000);
  const [vehDesc, setVehDesc] = useState('Unit terawat siap jalan lengkap dengan asuransi dasar.');
  const [vehPhotos, setVehPhotos] = useState<string[]>(['', '', '', '']);
  const [vehPhotoSizes, setVehPhotoSizes] = useState<(number | null)[]>([null, null, null, null]);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [activePhotoSlot, setActivePhotoSlot] = useState(0);
  const [vehFormError, setVehFormError] = useState('');
  const [savingVeh, setSavingVeh] = useState(false);

  const carVehicles = useMemo(
    () => vehicles.filter((v) => !isMotorcycleCategory(v.category)),
    [vehicles]
  );
  const motorcycleVehicles = useMemo(
    () => vehicles.filter((v) => isMotorcycleCategory(v.category)),
    [vehicles]
  );

  const openAddVehicleModal = (type: 'car' | 'motorcycle') => {
    setVehModalType(type);
    setVehName('');
    setVehFormError('');
    setActivePhotoSlot(0);
    setVehPhotoSizes([null, null, null, null]);
    setUploadingSlot(null);
    setVehLocationLabel(MANADO_DEFAULT_ROUTE.pickup.label);
    setVehLocationLat(MANADO_DEFAULT_ROUTE.pickup.lat);
    setVehLocationLng(MANADO_DEFAULT_ROUTE.pickup.lng);
    if (type === 'motorcycle') {
      setVehBrand('Yamaha');
      setVehCategory('Maxi Skuter');
      setVehFuel('Bensin');
      setVehSeats(2);
      setVehPlate('B 4501 MTO');
      setVehRate(150000);
      setVehDriverFee(0);
      setVehDesc('Unit motor terawat siap jalan lengkap dengan 2 helm SNI dan jas hujan.');
      setVehPhotos([MOTO_GALLERY_PRESETS[0].url, '', '', '']);
    } else {
      setVehBrand('Toyota');
      setVehCategory('MPV');
      setVehFuel('Hybrid');
      setVehSeats(7);
      setVehPlate('B 1234 LJR');
      setVehRate(850000);
      setVehDriverFee(250000);
      setVehDesc('Unit terawat siap jalan lengkap dengan asuransi dasar.');
      setVehPhotos([CAR_GALLERY_PRESETS[0].url, '', '', '']);
    }
    setShowVehicleModal(true);
  };

  // Edit rate modal state
  const [editingRateVehicle, setEditingRateVehicle] = useState<Vehicle | null>(null);
  const [editDailyRate, setEditDailyRate] = useState('');
  const [editDriverFee, setEditDriverFee] = useState('');
  const [editRateError, setEditRateError] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  // Expense form state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('BBM');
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
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossRevenue - totalExpenses;
    const avgOrder = paidBookings.length > 0 ? grossRevenue / paidBookings.length : 0;
    const rentedCount = vehicles.filter((v) => v.status === 'rented').length;
    const occupancyPct =
      vehicles.length > 0 ? Math.round((rentedCount / vehicles.length) * 100) : 0;

    // Breakdown by payment method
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

    // Breakdown by expense category for chart
    const expenseByCategory: Record<string, number> = {};
    expenses.forEach((e) => {
      expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + e.amount;
    });

    const chartData = [
      { label: 'Pendapatan', nilai: Math.round(grossRevenue / 1000) },
      { label: 'Pengeluaran', nilai: Math.round(totalExpenses / 1000) },
      { label: 'Laba Bersih', nilai: Math.round(Math.max(0, netProfit) / 1000) },
    ];

    return {
      grossRevenue,
      totalExpenses,
      netProfit,
      avgOrder,
      occupancyPct,
      paidCount: paidBookings.length,
      paymentRows: Object.values(byPayment).sort((a, b) => b.total - a.total),
      expenseByCategory: Object.entries(expenseByCategory),
      chartData,
    };
  }, [bookings, expenses, vehicles]);

  if (!userSignedIn || !isAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 mb-2">
          Panel Administrator OtoKlikAja
        </h1>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
          {userSignedIn
            ? `Akun ${userEmail || ''} bukan administrator terdaftar. Masuk menggunakan akun administrator untuk mengelola armada, pesanan, log WhatsApp, dan laporan keuangan.`
            : 'Masuk dengan akun Google administrator untuk mengelola armada, menugaskan pengemudi, memantau notifikasi WhatsApp, dan mengunduh laporan keuangan otomatis.'}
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
          ? 'Seluruh data armada dan biaya contoh sudah tersedia di database.'
          : `Berhasil menambahkan ${res.seededVehicles} unit armada dan ${res.seededExpenses} catatan biaya ke database.`
      );
    } catch {
      setFeedback('Gagal memuat data contoh. Periksa koneksi dan izin akun admin.');
    } finally {
      setSeedBusy(false);
    }
  };

  const handlePickVehiclePhoto = async (slotIdx: number, file: File | null) => {
    if (!file) return;
    setVehFormError('');
    setUploadingSlot(slotIdx);
    setActivePhotoSlot(slotIdx);
    try {
      const { dataUrl, sizeKB } = await compressImageFile(file);
      setVehPhotos((prev) => prev.map((item, i) => (i === slotIdx ? dataUrl : item)));
      setVehPhotoSizes((prev) => prev.map((item, i) => (i === slotIdx ? sizeKB : item)));
      setActivePhotoSlot(slotIdx < 3 ? slotIdx + 1 : 3);
    } catch (err) {
      setVehFormError(
        err instanceof Error ? err.message : 'Gagal memproses foto dari perangkat.'
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehName.trim()) return;
    if (uploadingSlot !== null) {
      setVehFormError('Mohon tunggu proses kompresi foto selesai.');
      return;
    }
    setVehFormError('');

    const rawPhotos = vehPhotos.map((u) => u.trim()).filter(Boolean);
    let totalPhotoChars = 0;
    for (const url of rawPhotos) {
      const isDataImage = url.startsWith('data:image/');
      const isWebOrLocal =
        url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/');
      if (!isDataImage && !isWebOrLocal) {
        setVehFormError('Format foto tidak valid. Ambil foto dari kamera, pilih dari galeri, atau pilih dari galeri studio.');
        return;
      }
      if (url.length > MAX_IMAGE_DATA_LENGTH) {
        setVehFormError('Ukuran salah satu foto terlalu besar. Mohon unggah ulang foto tersebut.');
        return;
      }
      totalPhotoChars += url.length;
    }
    if (totalPhotoChars > 760_000) {
      setVehFormError('Total ukuran 4 foto terlalu besar untuk disimpan. Kurangi jumlah foto atau unggah ulang.');
      return;
    }

    setSavingVeh(true);
    try {
      const isMoto = isMotorcycleCategory(vehCategory);
      const defaultImageByCategory: Record<VehicleCategory, string> = {
        MPV: DEFAULT_FLEET_CATALOG[0].imageUrl,
        SUV: DEFAULT_FLEET_CATALOG[1].imageUrl,
        'Sedan EV': DEFAULT_FLEET_CATALOG[2].imageUrl,
        Hatchback: DEFAULT_FLEET_CATALOG[3].imageUrl,
        Eksekutif: DEFAULT_FLEET_CATALOG[4].imageUrl,
        Matic: '/src/assets/images/moto_matic_urban_1798414006951.jpg',
        'Maxi Skuter': '/src/assets/images/moto_matic_urban_1798414006951.jpg',
        'Motor Listrik': '/src/assets/images/moto_electric_white_1798414006818.jpg',
        Sport: '/src/assets/images/moto_sport_touring_1798414008340.jpg',
      };
      const uniquePhotos = Array.from(new Set(rawPhotos)).slice(0, 4);
      const primaryImage = uniquePhotos[0] || defaultImageByCategory[vehCategory];
      const finalGallery = uniquePhotos.length > 0 ? uniquePhotos : [primaryImage];

      const id = sanitizeId(
        `${isMoto ? 'moto' : 'veh'}-${vehName.toLowerCase().replace(/\s+/g, '-')}-${Date.now().toString().slice(-4)}`
      );
      await upsertVehicle(
        {
          id,
          name: vehName,
          brand: vehBrand,
          category: vehCategory,
          city: 'Jakarta',
          locationLabel:
            vehLocationLabel.trim() ||
            `${vehLocationLat.toFixed(5)}, ${vehLocationLng.toFixed(5)}`,
          locationLat: vehLocationLat,
          locationLng: vehLocationLng,
          transmission: vehTransmission,
          seats: isMoto ? Math.min(2, Number(vehSeats) || 2) : Number(vehSeats) || 5,
          luggage: isMoto ? 1 : 3,
          fuel: vehFuel,
          year: 2026,
          plateNumber: vehPlate,
          dailyRate: Number(vehRate) || (isMoto ? 150000 : 750000),
          driverFeePerDay: isMoto ? 0 : Number(vehDriverFee) || 250000,
          status: 'available',
          imageUrl: primaryImage,
          imageUrls: finalGallery,
          description: vehDesc,
          features: isMoto
            ? ['2 Helm SNI', 'Jas Hujan', 'Asuransi Dasar']
            : ['AC Dingin', 'Asuransi Dasar', 'Bluetooth Audio'],
          rating: 5.0,
          totalTrips: 0,
        },
        true
      );
      await onRefreshVehicles();
      setShowVehicleModal(false);
      setVehName('');
      setTab(isMoto ? 'motorcycles' : 'cars');
      setFeedback(`Armada ${isMoto ? 'motor' : 'mobil'} baru berhasil disimpan dengan ${finalGallery.length} foto.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan armada baru.';
      setVehFormError(msg.startsWith('{') ? 'Izin database ditolak. Pastikan akun admin terverifikasi.' : msg);
    } finally {
      setSavingVeh(false);
    }
  };

  const openEditRate = (vehicle: Vehicle) => {
    setEditingRateVehicle(vehicle);
    setEditDailyRate(String(vehicle.dailyRate));
    setEditDriverFee(String(vehicle.driverFeePerDay));
    setEditRateError('');
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRateVehicle) return;
    const isMoto = isMotorcycleCategory(editingRateVehicle.category);
    const nextDaily = Number(editDailyRate);
    const nextDriver = isMoto ? 0 : Number(editDriverFee);
    if (!Number.isFinite(nextDaily) || nextDaily <= 0 || nextDaily > 100000000) {
      setEditRateError('Masukkan tarif sewa per hari yang valid (Rp 1 – Rp 100.000.000).');
      return;
    }
    if (!isMoto && (!Number.isFinite(nextDriver) || nextDriver < 0 || nextDriver > 20000000)) {
      setEditRateError('Masukkan tarif pengemudi per hari yang valid (Rp 0 – Rp 20.000.000).');
      return;
    }
    setSavingRate(true);
    setEditRateError('');
    try {
      await updateVehicleRates(editingRateVehicle, nextDaily, nextDriver);
      await onRefreshVehicles();
      setFeedback(
        isMoto
          ? `Tarif ${editingRateVehicle.name} diperbarui menjadi ${formatIDR(nextDaily)}/hari.`
          : `Tarif ${editingRateVehicle.name} diperbarui menjadi ${formatIDR(nextDaily)}/hari (supir ${formatIDR(nextDriver)}/hari).`
      );
      setEditingRateVehicle(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui tarif armada.';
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

  const handleExportCSV = () => {
    const headers = ['Tipe', 'Tanggal', 'Referensi/Judul', 'Pemesan', 'Kategori/Armada', 'Metode/Status', 'Nominal (IDR)'];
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
      ]);
    const expenseRows = expenses.map((e) => [
      'Pengeluaran',
      e.date,
      e.title,
      '-',
      e.category,
      e.vehicleName,
      -e.amount,
    ]);
    downloadCSV('Laporan-Keuangan-OtoKlikAja.csv', headers, [...incomeRows, ...expenseRows]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Manajemen Admin
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola armada, status pesanan, notifikasi WhatsApp, dan laporan keuangan otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenTracking}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-teal-400" />
            Lacak Pengemudi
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
            onClick={() => openAddVehicleModal(tab === 'motorcycles' ? 'motorcycle' : 'car')}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {tab === 'motorcycles' ? 'Tambah Motor' : 'Tambah Mobil'}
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
            { id: 'cars', label: `Mobil (${carVehicles.length})` },
            { id: 'motorcycles', label: `Motor (${motorcycleVehicles.length})` },
            { id: 'bookings', label: `Pesanan (${bookings.length})` },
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

      {/* TAB 1A: Car Fleet Management */}
      {tab === 'cars' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3.5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Panel Armada Mobil
              </h2>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                {carVehicles.length} unit ·{' '}
                {carVehicles.filter((v) => v.status === 'available').length} tersedia ·{' '}
                {carVehicles.filter((v) => v.status === 'rented').length} disewa ·{' '}
                {carVehicles.filter((v) => v.status === 'maintenance').length} servis
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddVehicleModal('car')}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Unit Mobil
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {carVehicles.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Belum ada unit mobil terdaftar.
                </p>
                <button
                  type="button"
                  onClick={() => openAddVehicleModal('car')}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Mobil Pertama
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Armada Mobil</th>
                      <th className="px-4 py-3">Lokasi Unit</th>
                      <th className="px-4 py-3">Plat</th>
                      <th className="px-4 py-3 text-right">Tarif/Hari</th>
                      <th className="px-4 py-3 text-right">Supir/Hari</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {carVehicles.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{v.name}</p>
                          <p className="text-xs text-slate-500">
                            {v.brand} · {v.category} · {v.seats} kursi · {v.transmission}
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
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {v.plateNumber}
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
                            <option value="rented">Disewa</option>
                            <option value="maintenance">Servis</option>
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
                              title="Hapus mobil"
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

      {/* TAB 1B: Motorcycle Fleet Management */}
      {tab === 'motorcycles' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3.5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Panel Armada Motor
              </h2>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                {motorcycleVehicles.length} unit ·{' '}
                {motorcycleVehicles.filter((v) => v.status === 'available').length} tersedia ·{' '}
                {motorcycleVehicles.filter((v) => v.status === 'rented').length} disewa ·{' '}
                {motorcycleVehicles.filter((v) => v.status === 'maintenance').length} servis
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddVehicleModal('motorcycle')}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Unit Motor
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {motorcycleVehicles.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  Belum ada unit motor terdaftar. Klik Muat Data Contoh atau tambah unit motor baru.
                </p>
                <button
                  type="button"
                  onClick={() => openAddVehicleModal('motorcycle')}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Motor Pertama
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Armada Motor</th>
                      <th className="px-4 py-3">Lokasi Unit</th>
                      <th className="px-4 py-3">Plat</th>
                      <th className="px-4 py-3 text-right">Tarif/Hari</th>
                      <th className="px-4 py-3">Skema</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {motorcycleVehicles.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{v.name}</p>
                          <p className="text-xs text-slate-500">
                            {v.brand} · {v.category} · {v.transmission} · {v.fuel}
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
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {v.plateNumber}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatIDR(v.dailyRate)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          Lepas kunci · 2 helm SNI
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
                            <option value="rented">Disewa</option>
                            <option value="maintenance">Servis</option>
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
                              title="Hapus motor"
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

      {/* TAB 2: Bookings & Driver Assignment */}
      {tab === 'bookings' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {bookings.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-600">
              Belum ada pesanan masuk dari pelanggan.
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
                            · {b.withDriver ? `Supir: ${b.driverName}` : 'Lepas Kunci'}
                          </span>
                        </p>
                        <p>
                          <span className="font-medium text-slate-700">Jemput:</span>{' '}
                          {b.pickupLocation || '-'}
                        </p>
                        <p>
                          <span className="font-medium text-slate-700">Tujuan:</span>{' '}
                          {b.dropoffLocation || '-'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <p className="text-sm font-bold tabular-nums text-slate-900">
                          {formatIDR(b.totalAmount)}
                        </p>
                        <div className="flex items-center gap-2">
                          <select
                            value={b.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value as BookingStatus;
                              const driver = DEFAULT_DRIVERS[0];
                              await adminUpdateBookingAndNotify(
                                b,
                                nextStatus,
                                b.withDriver ? b.driverName || driver.name : 'Lepas Kunci',
                                b.withDriver ? b.driverPhone || driver.phone : '-'
                              );
                              setFeedback(`Status ${b.bookingCode} diperbarui ke ${STATUS_LABELS[nextStatus].label} & notifikasi WA dicatat.`);
                            }}
                            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5"
                          >
                            <option value="confirmed">Dikonfirmasi</option>
                            <option value="en_route">Supir Menuju</option>
                            <option value="active">Berlangsung</option>
                            <option value="completed">Selesai</option>
                            <option value="cancelled">Dibatalkan</option>
                          </select>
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
                      <th className="px-4 py-3">Armada &amp; Rute</th>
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
                              {b.withDriver ? `Supir: ${b.driverName}` : 'Lepas Kunci'}
                            </p>
                            <p className="text-xs text-slate-600 mt-1 max-w-xs">
                              <span className="font-medium text-slate-700">Jemput:</span>{' '}
                              {b.pickupLocation || '-'}
                            </p>
                            <p className="text-xs text-slate-500 max-w-xs">
                              <span className="font-medium text-slate-700">Tujuan:</span>{' '}
                              {b.dropoffLocation || '-'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                            {formatIDR(b.totalAmount)}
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
                                  b.withDriver ? b.driverName || driver.name : 'Lepas Kunci',
                                  b.withDriver ? b.driverPhone || driver.phone : '-'
                                );
                                setFeedback(`Status ${b.bookingCode} diperbarui ke ${STATUS_LABELS[nextStatus].label} & notifikasi WA dicatat.`);
                              }}
                              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5"
                            >
                              <option value="confirmed">Dikonfirmasi</option>
                              <option value="en_route">Supir Menuju</option>
                              <option value="active">Berlangsung</option>
                              <option value="completed">Selesai</option>
                              <option value="cancelled">Dibatalkan</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onTrackBooking(b)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              GPS
                            </button>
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

          {/* 4-Column KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Pendapatan Kotor</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {formatIDR(financeStats.grossRevenue)}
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
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs text-slate-500">Okupansi Armada</p>
              <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {financeStats.occupancyPct}%
              </p>
            </div>
          </div>

          {/* Chart & Payment Breakdown */}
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
                    <Tooltip
                      formatter={(value) => formatIDR(Number(value) * 1000)}
                    />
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

          {/* Add Expense Form + Ledger Table */}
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
                placeholder="Nama biaya (mis. Ganti oli)"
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

      {/* Add Vehicle Modal */}
      {showVehicleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveVehicle}
            className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-xl border border-slate-200 max-h-[92vh] overflow-y-auto p-5 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {vehModalType === 'motorcycle'
                  ? 'Tambah Unit Motor Baru'
                  : 'Tambah Unit Mobil Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowVehicleModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  {vehModalType === 'motorcycle' ? 'Nama Unit Motor' : 'Nama Unit Mobil'}
                </span>
                <input
                  required
                  type="text"
                  value={vehName}
                  onChange={(e) => setVehName(e.target.value)}
                  placeholder={
                    vehModalType === 'motorcycle'
                      ? 'Contoh: Yamaha NMAX Turbo 155'
                      : 'Contoh: Alphard Hybrid 2025'
                  }
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Merek</span>
                <input required type="text" value={vehBrand} onChange={(e) => setVehBrand(e.target.value)} className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Plat Nomor</span>
                <input required type="text" value={vehPlate} onChange={(e) => setVehPlate(e.target.value)} className="w-full min-h-[40px] px-3 py-2 font-mono border border-slate-200 rounded-lg" />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Kategori</span>
                <select
                  value={vehCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value as VehicleCategory;
                    setVehCategory(nextCat);
                    if (nextCat === 'Motor Listrik') {
                      setVehFuel('Listrik');
                    }
                  }}
                  className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {(vehModalType === 'motorcycle' ? MOTORCYCLE_CATEGORIES : CAR_CATEGORIES).map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Transmisi</span>
                <select value={vehTransmission} onChange={(e) => setVehTransmission(e.target.value as TransmissionType)} className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  <option value="Otomatis">Otomatis</option>
                  <option value="Manual">Manual</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Bahan Bakar</span>
                <select value={vehFuel} onChange={(e) => setVehFuel(e.target.value as FuelType)} className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  <option value="Bensin">Bensin</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Listrik">Listrik</option>
                  <option value="Diesel">Diesel</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Tarif/Hari (Rp)</span>
                <input required type="number" min={25000} step={5000} value={vehRate} onChange={(e) => setVehRate(Number(e.target.value))} className="w-full min-h-[40px] px-3 py-2 tabular-nums border border-slate-200 rounded-lg" />
              </label>
              {isMotorcycleCategory(vehCategory) ? (
                <div className="flex items-end">
                  <p className="w-full min-h-[40px] px-3 py-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg flex items-center">
                    Armada motor disewakan lepas kunci (termasuk 2 helm SNI).
                  </p>
                </div>
              ) : (
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 block mb-1">Tarif Supir/Hari (Rp)</span>
                  <input required type="number" min={0} step={5000} value={vehDriverFee} onChange={(e) => setVehDriverFee(Number(e.target.value))} className="w-full min-h-[40px] px-3 py-2 tabular-nums border border-slate-200 rounded-lg" />
                </label>
              )}
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  {isMotorcycleCategory(vehCategory) ? 'Kapasitas Orang' : 'Jumlah Kursi'}
                </span>
                <input required type="number" min={1} max={isMotorcycleCategory(vehCategory) ? 2 : 16} value={vehSeats} onChange={(e) => setVehSeats(Number(e.target.value))} className="w-full min-h-[40px] px-3 py-2 tabular-nums border border-slate-200 rounded-lg" />
              </label>
              <label className="sm:col-span-2 block">
                <span className="text-xs font-medium text-slate-700 block mb-1">Deskripsi</span>
                <textarea rows={2} value={vehDesc} onChange={(e) => setVehDesc(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </label>
              <LocationMapPicker
                lat={vehLocationLat}
                lng={vehLocationLng}
                locationLabel={vehLocationLabel}
                onChangeCoords={(nextLat, nextLng) => {
                  setVehLocationLat(nextLat);
                  setVehLocationLng(nextLng);
                }}
                onChangeLabel={setVehLocationLabel}
              />
            </div>

            {/* Multi-photo gallery section */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-teal-700" />
                    Foto Tampilan Beranda (maks. 4 foto)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ambil foto langsung dari kamera ponsel atau pilih dari galeri. Foto utama tampil pertama di beranda.
                  </p>
                </div>
                <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
                  {vehPhotos.filter((u) => u.trim()).length}/4 terisi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    'Foto 1 · Utama (Sampul)',
                    'Foto 2 · Tampak Samping',
                    vehModalType === 'motorcycle'
                      ? 'Foto 3 · Tampak Belakang'
                      : 'Foto 3 · Interior / Kabin',
                    'Foto 4 · Detail / Tambahan',
                  ] as const
                ).map((label, idx) => {
                  const url = vehPhotos[idx] || '';
                  const sizeKB = vehPhotoSizes[idx];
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
                              setVehPhotos((prev) =>
                                prev.map((item, i) => (i === idx ? '' : item))
                              );
                              setVehPhotoSizes((prev) =>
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
                              void handlePickVehiclePhoto(idx, file);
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
                              void handlePickVehiclePhoto(idx, file);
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
                  {(vehModalType === 'motorcycle' ? MOTO_GALLERY_PRESETS : CAR_GALLERY_PRESETS).map(
                    (preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => {
                          setVehPhotos((prev) =>
                            prev.map((item, i) => (i === activePhotoSlot ? preset.url : item))
                          );
                          setVehPhotoSizes((prev) =>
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
                    )
                  )}
                </div>
              </div>

              {vehFormError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {vehFormError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setShowVehicleModal(false)} className="min-h-[40px] px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={savingVeh} className="min-h-[40px] px-5 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer disabled:opacity-60">
                {savingVeh ? 'Menyimpan...' : 'Simpan Armada'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Vehicle Rate Modal */}
      {editingRateVehicle && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ubah Tarif Armada"
        >
          <form
            onSubmit={handleSaveRates}
            className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border border-slate-200 p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Ubah Tarif Armada
                </h3>
                <p className="text-xs text-slate-500">
                  {editingRateVehicle.name} · {editingRateVehicle.plateNumber} ·{' '}
                  {editingRateVehicle.locationLabel || 'Manado & Sekitarnya'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRateVehicle(null)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 block mb-1">
                  Tarif Sewa per Hari (Rp)
                </span>
                <input
                  required
                  type="number"
                  min={1000}
                  max={100000000}
                  step={1000}
                  value={editDailyRate}
                  onChange={(e) => setEditDailyRate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 font-mono tabular-nums text-base font-semibold border border-slate-300 rounded-lg"
                />
                <span className="block text-xs text-teal-700 font-medium tabular-nums mt-1">
                  Tampilan harga: {formatIDR(Number(editDailyRate) || 0)} / hari
                </span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(isMotorcycleCategory(editingRateVehicle.category)
                    ? [-25000, 25000, 50000, 100000]
                    : [-50000, 50000, 100000, 250000]
                  ).map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() =>
                        setEditDailyRate(
                          String(Math.max(10000, (Number(editDailyRate) || 0) + delta))
                        )
                      }
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 tabular-nums cursor-pointer"
                    >
                      {delta > 0 ? `+${delta / 1000}rb` : `${delta / 1000}rb`}
                    </button>
                  ))}
                </div>
              </label>

              {isMotorcycleCategory(editingRateVehicle.category) ? (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
                  Armada motor disewakan lepas kunci (termasuk 2 helm SNI dan jas hujan).
                </p>
              ) : (
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 block mb-1">
                    Tarif Pengemudi per Hari (Rp)
                  </span>
                  <input
                    required
                    type="number"
                    min={0}
                    max={20000000}
                    step={1000}
                    value={editDriverFee}
                    onChange={(e) => setEditDriverFee(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 font-mono tabular-nums text-base font-semibold border border-slate-300 rounded-lg"
                  />
                  <span className="block text-xs text-slate-600 tabular-nums mt-1">
                    Tampilan biaya supir: {formatIDR(Number(editDriverFee) || 0)} / hari
                  </span>
                </label>
              )}

              {editRateError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {editRateError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingRateVehicle(null)}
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
    </div>
  );
};
