import React from 'react';
import {
  CarFront,
  ClipboardList,
  LogOut,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';

export type AppView = 'fleet' | 'tracking' | 'orders' | 'admin';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'fleet', label: 'Armada', icon: CarFront },
  { id: 'orders', label: 'Pesanan', icon: ClipboardList },
  { id: 'admin', label: 'Admin', icon: ShieldCheck },
];

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onNavigate,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}) => {
  const visibleItems = NAV_ITEMS;

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 h-14">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('fleet')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            OtoKlikAja
          </button>

          {/* Zone 2: clean single-line text nav links (Desktop) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {visibleItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-teal-700 border-teal-700 font-semibold'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {authLoading ? (
              <div className="h-9 w-24 rounded-lg bg-slate-100 animate-pulse" />
            ) : user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Keluar dari ${user.email || 'akun'}`}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[110px] sm:max-w-[140px] truncate">
                  {user.displayName?.split(' ')[0] || 'Akun'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Thumb Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi ponsel"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 h-14 pb-[env(safe-area-inset-bottom)]"
      >
        <div
          className={`grid h-full ${
            visibleItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  isActive ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className={`text-[11px] leading-tight mt-0.5 whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
