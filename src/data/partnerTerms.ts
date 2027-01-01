export const PARTNER_TERMS_VERSION = '2026-12-v1';
export const PARTNER_TERMS_EFFECTIVE_DATE = '31 Desember 2026';

export interface PartnerTermsSection {
  number: string;
  title: string;
  points: string[];
}

export function getPartnerTermsSections(platformFeeRate: number): PartnerTermsSection[] {
  const safeRate = Number.isFinite(platformFeeRate) ? platformFeeRate : 10;
  return [
    {
      number: '01',
      title: 'Komisi Platform & Jadwal Pencairan Dana',
      points: [
        `Setiap transaksi sewa yang selesai dikenakan komisi platform sebesar ${safeRate}% dari biaya sewa dan biaya antar (mengikuti tarif platform aktif saat transaksi dibuat).`,
        'Pencairan pendapatan bersih mitra diproses setelah status pesanan dinyatakan selesai tanpa sengketa oleh penyewa dan dikonfirmasi melalui Admin SewaKlikAja.',
        'Mitra wajib mencantumkan tarif sewa harian, biaya antar, dan deposit jaminan secara transparan tanpa biaya tersembunyi di luar aplikasi.',
      ],
    },
    {
      number: '02',
      title: 'Standar Kondisi Aman & Larangan Barang Ilegal',
      points: [
        'Semua barang, alat, dan unit yang ditayangkan wajib dalam kondisi bersih, terawat, aman digunakan, serta sesuai dengan foto dan deskripsi katalog.',
        'Mitra dilarang keras menyewakan barang hasil tindak pidana, barang berbahaya tanpa izin resmi, produk ilegal, atau barang milik pihak lain tanpa kuasa tertulis.',
        'Mitra bertanggung jawab penuh memeriksa kelayakan dan kelengkapan aksesoris sebelum serah terima kepada penyewa.',
      ],
    },
    {
      number: '03',
      title: 'Pembatalan, Denda & Penyelesaian Sengketa',
      points: [
        'Mitra wajib menjaga ketersediaan stok dan memblokir jadwal secara berkala agar tidak terjadi bentrok pesanan pada tanggal yang sama.',
        'Pembatalan sepihak tanpa alasan jelas yang merugikan penyewa dapat memicu pengembalian dana penuh kepada penyewa dan catatan evaluasi pada toko mitra.',
        'Aturan keterlambatan, kehilangan, atau kerusakan barang wajib diselesaikan secara musyawarah dengan dokumentasi serah terima; Admin SewaKlikAja berperan sebagai mediator melalui WhatsApp resmi.',
      ],
    },
    {
      number: '04',
      title: 'Legalitas & Dokumen Khusus Kendaraan (Mobil / Motor)',
      points: [
        'Untuk kategori Mobil dan Motor, mitra wajib memastikan unit memiliki STNK asli dan masih aktif, pajak kendaraan hidup, serta kondisi mesin/rem/lampu yang laik jalan.',
        'Nomor plat dan identitas kendaraan yang dicantumkan pada katalog wajib sesuai dengan dokumen fisik unit yang diserahkan kepada penyewa.',
        'Mitra berhak melakukan verifikasi SIM aktif penyewa sebelum menyerahkan unit kendaraan demi keselamatan bersama.',
      ],
    },
    {
      number: '05',
      title: 'Sanksi, Penangguhan & Blokir Toko',
      points: [
        'Data KTP/identitas pemilik toko yang diunggah hanya digunakan untuk verifikasi internal SewaKlikAja dan disimpan secara privat (hanya dapat diakses pemilik akun dan Admin).',
        'Admin berhak menolak pendaftaran apabila foto identitas buram, tidak sesuai nama pemilik, atau data toko tidak valid. Mitra yang ditolak dapat mengunggah ulang KTP untuk peninjauan kembali.',
        'Pelanggaran berulang, penipuan, atau keluhan berat dari penyewa dapat berakibat pada peringatan tertulis, penangguhan sementara (suspended), hingga penutupan permanen akun toko mitra.',
      ],
    },
  ];
}
