import { Booking, PAYMENT_METHOD_LABELS, WhatsappMessageType } from '../types';
import { formatIDR, formatShortDate, normalizePhoneForWA } from './format';

export const ADMIN_WHATSAPP_NUMBER = '085397312900';
export const ADMIN_WHATSAPP_DISPLAY = '0853-9731-2900';

export function buildWhatsappMessage(
  booking: Pick<
    Booking,
    | 'bookingCode'
    | 'customerName'
    | 'vehicleName'
    | 'vehiclePlate'
    | 'startDate'
    | 'endDate'
    | 'days'
    | 'pickupLocation'
    | 'dropoffLocation'
    | 'withDriver'
    | 'driverName'
    | 'driverPhone'
    | 'totalAmount'
    | 'paymentMethod'
  >,
  type: WhatsappMessageType
): string {
  const paymentLabel = PAYMENT_METHOD_LABELS[booking.paymentMethod]?.label || booking.paymentMethod;
  const driverLine = booking.withDriver
    ? `Pengantaran / Kurir: ${booking.driverName || 'Sedang ditugaskan'} (${booking.driverPhone || '-'})`
    : 'Serah Terima: Ambil Sendiri';

  switch (type) {
    case 'driver_assigned':
      return [
        `Halo ${booking.customerName}, kurir untuk pesanan *${booking.bookingCode}* telah ditugaskan.`,
        '',
        `Alat / Barang: ${booking.vehicleName} (${booking.vehiclePlate})`,
        driverLine,
        `Alamat Antar / Ambil: ${booking.pickupLocation}`,
        `Catatan Lokasi: ${booking.dropoffLocation}`,
        '',
        'Tim operasional SewaKlikAja akan mengoordinasikan serah terima barang Anda melalui WhatsApp.',
      ].join('\n');
    case 'driver_arriving':
      return [
        `Halo ${booking.customerName}, kurir ${booking.driverName} sedang menuju lokasi Anda untuk pesanan *${booking.bookingCode}*.`,
        '',
        `Alat / Barang: ${booking.vehicleName} (${booking.vehiclePlate})`,
        `Alamat Antar: ${booking.pickupLocation}`,
        `Catatan: ${booking.dropoffLocation}`,
        `Kontak Kurir: ${booking.driverPhone}`,
        '',
        'Mohon bersiap menerima barang Anda. Terima kasih telah menyewa di SewaKlikAja.',
      ].join('\n');
    case 'trip_completed':
      return [
        `Terima kasih ${booking.customerName}! Masa sewa untuk pesanan *${booking.bookingCode}* telah selesai.`,
        '',
        `Alat / Barang: ${booking.vehicleName}`,
        `Periode: ${formatShortDate(booking.startDate)} - ${formatShortDate(booking.endDate)} (${booking.days} hari)`,
        `Total Dibayar: ${formatIDR(booking.totalAmount)}`,
        '',
        'Sampai jumpa di penyewaan alat & barang berikutnya bersama SewaKlikAja.',
      ].join('\n');
    case 'payment_receipt':
      return [
        `Bukti Pembayaran Lunas — SewaKlikAja`,
        `Kode Pesanan: *${booking.bookingCode}*`,
        `Nama: ${booking.customerName}`,
        `Metode: ${paymentLabel}`,
        `Total: *${formatIDR(booking.totalAmount)}*`,
        '',
        `Simpan pesan ini sebagai bukti pembayaran resmi. Info admin: ${ADMIN_WHATSAPP_DISPLAY}.`,
      ].join('\n');
    case 'booking_confirmed':
    default:
      return [
        `Konfirmasi Pesanan *SewaKlikAja*`,
        `Kode Pesanan: *${booking.bookingCode}*`,
        '',
        `Halo ${booking.customerName}, pembayaran instan Anda sebesar *${formatIDR(booking.totalAmount)}* (${paymentLabel}) telah *LUNAS*.`,
        '',
        `Alat / Barang: ${booking.vehicleName} (${booking.vehiclePlate})`,
        `Periode: ${formatShortDate(booking.startDate)} - ${formatShortDate(booking.endDate)} (${booking.days} hari)`,
        `Alamat Antar / Ambil: ${booking.pickupLocation}`,
        `Catatan: ${booking.dropoffLocation}`,
        driverLine,
        '',
        `Mohon konfirmasi bukti pembayaran ke WhatsApp Admin SewaKlikAja (${ADMIN_WHATSAPP_DISPLAY}). Tim kami akan segera menyiapkan barang sewaan Anda.`,
      ].join('\n');
  }
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const normalized = normalizePhoneForWA(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export const WHATSAPP_TYPE_LABELS: Record<WhatsappMessageType, string> = {
  booking_confirmed: 'Konfirmasi Pesanan',
  driver_assigned: 'Penugasan Kurir',
  driver_arriving: 'Kurir Menuju Lokasi',
  trip_completed: 'Sewa Selesai',
  payment_receipt: 'Bukti Pembayaran',
};
