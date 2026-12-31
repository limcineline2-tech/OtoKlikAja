import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'bottom';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const guideModal = showGuide ? (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Panduan install aplikasi SewaKlikAja"
    >
      <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl bg-white p-5 border border-slate-200 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="Logo SewaKlikAja"
              className="w-11 h-11 rounded-xl shrink-0"
            />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Install SewaKlikAja
              </h3>
              <p className="text-xs text-slate-500">
                {isIOS ? 'Panduan untuk iPhone / iPad' : 'Pasang ke layar utama perangkat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Tutup panduan"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="text-sm text-slate-700 space-y-2 list-decimal list-inside leading-relaxed">
            <li>
              Ketuk tombol{' '}
              <strong className="inline-flex items-center gap-1">
                <Share className="w-3.5 h-3.5" /> Bagikan
              </strong>{' '}
              di bilah bawah Safari.
            </li>
            <li>
              Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong>.
            </li>
            <li>
              Ketuk <strong>Tambah</strong> untuk menampilkan ikon SewaKlikAja di HP Anda.
            </li>
          </ol>
        ) : (
          <ol className="text-sm text-slate-700 space-y-2 list-decimal list-inside leading-relaxed">
            <li>
              Buka menu browser (ikon <strong>⋮</strong> di kanan atas Chrome / Edge).
            </li>
            <li>
              Pilih <strong>Install aplikasi</strong> atau{' '}
              <strong>Tambahkan ke layar utama</strong>.
            </li>
            <li>
              Konfirmasi <strong>Install</strong> agar SewaKlikAja tampil seperti aplikasi HP.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="w-full min-h-[42px] rounded-lg bg-teal-700 py-2 text-sm font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
        >
          Mengerti
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'bottom') {
    return (
      <>
        <section
          aria-label="Install aplikasi SewaKlikAja"
          className="border-t border-slate-200 bg-teal-50/70"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="Ikon Aplikasi SewaKlikAja"
                className="w-12 h-12 rounded-xl shrink-0 shadow-xs"
              />
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>Pasang Aplikasi SewaKlikAja</span>
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  Lebih cepat dibuka dari layar utama HP &amp; tetap nyaman saat koneksi lambat.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleAction()}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 active:scale-[0.99] transition-all shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Install Aplikasi</span>
            </button>
          </div>
        </section>
        {guideModal}
      </>
    );
  }

  // Header variant: keep header uncluttered by only showing when native prompt or iOS is active
  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleAction()}
        title="Install aplikasi SewaKlikAja di layar utama"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Pasang App</span>
      </button>
      {guideModal}
    </>
  );
};
