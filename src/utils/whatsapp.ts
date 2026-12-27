import { Booking, PAYMENT_METHOD_LABELS, WhatsappMessageType } from '../types';
import { formatIDR, formatShortDate, normalizePhoneForWA } from './format';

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
    ? `Pengemudi: ${booking.driverName || 'Sedang ditugaskan'} (${booking.driverPhone || '-'})`
    : 'Layanan: Lepas Kunci';

  switch (type) {
    case 'driver_assigned':
      return [
        `Halo ${booking.customerName}, pengemudi untuk pesanan *${booking.bookingCode}* telah ditugaskan.`,
        '',
        `Armada: ${booking.vehicleName} (${booking.vehiclePlate})`,
        driverLine,
        `Titik Jemput: ${booking.pickupLocation}`,
        '',
        'Tim operasional OtoKlikAja akan mengoordinasikan penjemputan Anda dan menghubungi melalui WhatsApp jika ada pembaruan.',
      ].join('\n');
    case 'driver_arriving':
      return [
        `Halo ${booking.customerName}, pengemudi ${booking.driverName} sedang menuju lokasi penjemputan Anda untuk pesanan *${booking.bookingCode}*.`,
        '',
        `Armada: ${booking.vehicleName} (${booking.vehiclePlate})`,
        `Titik Jemput: ${booking.pickupLocation}`,
        `Kontak Supir: ${booking.driverPhone}`,
        '',
        'Mohon bersiap 5 menit sebelum kedatangan. Terima kasih telah menggunakan OtoKlikAja.',
      ].join('\n');
    case 'trip_completed':
      return [
        `Terima kasih ${booking.customerName}! Perjalanan Anda untuk pesanan *${booking.bookingCode}* telah selesai.`,
        '',
        `Armada: ${booking.vehicleName}`,
        `Periode: ${formatShortDate(booking.startDate)} - ${formatShortDate(booking.endDate)} (${booking.days} hari)`,
        `Total Dibayar: ${formatIDR(booking.totalAmount)}`,
        '',
        'Semoga perjalanan Anda menyenangkan dan sampai jumpa di pemesanan berikutnya bersama OtoKlikAja.',
      ].join('\n');
    case 'payment_receipt':
      return [
        `Bukti Pembayaran Lunas — OtoKlikAja`,
        `Kode Pesanan: *${booking.bookingCode}*`,
        `Nama: ${booking.customerName}`,
        `Metode: ${paymentLabel}`,
        `Total: *${formatIDR(booking.totalAmount)}*`,
        '',
        'Simpan pesan ini sebagai bukti pembayaran resmi.',
      ].join('\n');
    case 'booking_confirmed':
    default:
      return [
        `Konfirmasi Pesanan *OtoKlikAja*`,
        `Kode Pesanan: *${booking.bookingCode}*`,
        '',
        `Halo ${booking.customerName}, pembayaran instan Anda sebesar *${formatIDR(booking.totalAmount)}* (${paymentLabel}) telah *LUNAS*.`,
        '',
        `Armada: ${booking.vehicleName} (${booking.vehiclePlate})`,
        `Periode: ${formatShortDate(booking.startDate)} - ${formatShortDate(booking.endDate)} (${booking.days} hari)`,
        `Titik Jemput: ${booking.pickupLocation}`,
        driverLine,
        '',
        'Tim OtoKlikAja akan mengoordinasikan keberangkatan armada Anda dan mengirimkan pembaruan melalui WhatsApp ini.',
      ].join('\n');
  }
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const normalized = normalizePhoneForWA(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export const WHATSAPP_TYPE_LABELS: Record<WhatsappMessageType, string> = {
  booking_confirmed: 'Konfirmasi Pesanan',
  driver_assigned: 'Penugasan Pengemudi',
  driver_arriving: 'Supir Menuju Lokasi',
  trip_completed: 'Perjalanan Selesai',
  payment_receipt: 'Bukti Pembayaran',
};
