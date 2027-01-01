import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleUpdating = () => setIsUpdating(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pwa-updating', handleUpdating);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pwa-updating', handleUpdating);
    };
  }, []);

  if (isUpdating) {
    return (
      <div
        role="status"
        className="fixed left-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6 z-[9999] inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
      >
        <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
        <span>Memperbarui ke versi terbaru...</span>
      </div>
    );
  }

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed left-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6 z-50 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — data tersimpan sementara ditampilkan</span>
    </div>
  );
};
