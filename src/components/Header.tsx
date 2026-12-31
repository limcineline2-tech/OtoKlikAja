import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ClipboardList,
  Home,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  Store,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { hasCustomerAccess, UserProfile } from '../types';
import { GoogleGlyph } from './GoogleGlyph';
import { PWAInstallButton } from './PWAInstallButton';

export type AppView = 'fleet' | 'tracking' | 'orders' | 'partner' | 'admin';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  authLoading: boolean;
  onOpenAuthModal: (mode: 'login' | 'signup', role: 'customer' | 'partner') => void;
  onQuickGmailLogin: (role: 'customer' | 'partner') => void;
  onSignOut: () => void;
  onOpenPartnerSignup: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onNavigate,
  user,
  userProfile,
  isAdmin,
  authLoading,
  onOpenAuthModal,
  onQuickGmailLogin,
  onSignOut,
}) => {
  const [authMenuOpen, setAuthMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isPartner = userProfile?.role === 'partner';
  const hasCustomer = hasCustomerAccess(userProfile);

  useEffect(() => {
    if (!authMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setAuthMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAuthMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [authMenuOpen]);

  const visibleItems: NavItem[] = [
    {
      id: 'fleet',
      label: 'Beranda',
      icon: Home,
      active: activeView === 'fleet',
      onClick: () => onNavigate('fleet'),
    },
  ];

  if (isAdmin) {
    visibleItems.push({
      id: 'admin',
      label: 'Admin',
      icon: ShieldCheck,
      active: activeView === 'admin' || activeView === 'tracking',
      onClick: () => onNavigate('admin'),
    });
  } else {
    if (isPartner) {
      visibleItems.push({
        id: 'partner',
        label: 'Mitra',
        icon: Store,
        active: activeView === 'partner',
        onClick: () => onNavigate('partner'),
      });
    }
    if (user && (hasCustomer || !isPartner)) {
      visibleItems.push({
        id: 'orders',
        label: 'Penyewa',
        icon: ClipboardList,
        active: activeView === 'orders',
        onClick: () => onNavigate('orders'),
      });
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          {/* Zone 1: Brand logo mark + wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('fleet')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/logo-mark.png"
              alt="Logo SewaKlikAja"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span>
              <span className="text-slate-900">SewaKlik</span>
              <span className="text-teal-700">Aja</span>
            </span>
          </button>

          {/* Zone 2: clean single-line text nav links (Desktop) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {visibleItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  item.active
                    ? 'text-teal-700 border-teal-700 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Install App (when available) + primary auth action */}
          <div className="flex items-center gap-2 shrink-0 relative" ref={menuRef}>
            <PWAInstallButton />
            {authLoading ? (
              <div className="h-9 w-28 rounded-lg bg-slate-100 animate-pulse" />
            ) : user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={`Keluar dari ${user.email || 'akun'}`}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[110px] sm:max-w-[140px] truncate">
                  {userProfile?.storeName ||
                    userProfile?.displayName?.split(' ')[0] ||
                    user.displayName?.split(' ')[0] ||
                    'Akun'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setAuthMenuOpen((prev) => !prev)}
                  aria-expanded={authMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Masuk / Daftar</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      authMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {authMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Menu login atau daftar akun"
                    className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-50 space-y-1.5"
                  >
                    <div className="px-2.5 pt-1.5 pb-1 flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Masuk dengan Gmail
                      </p>
                      <GoogleGlyph className="w-3.5 h-3.5" />
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAuthMenuOpen(false);
                        onQuickGmailLogin('customer');
                      }}
                      className="w-full flex items-center gap-3 px-2.5 py-2.5 text-left rounded-lg hover:bg-teal-50/70 transition-colors cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        <GoogleGlyph className="w-4 h-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <ShoppingBag className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span className="truncate">Masuk sebagai Penyewa</span>
                        </span>
                        <span className="block text-xs text-slate-500">
                          Langsung pilih akun Gmail Anda
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAuthMenuOpen(false);
                        onQuickGmailLogin('partner');
                      }}
                      className="w-full flex items-center gap-3 px-2.5 py-2.5 text-left rounded-lg hover:bg-teal-50/70 transition-colors cursor-pointer"
                    >
                      <span className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        <GoogleGlyph className="w-4 h-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <Store className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span className="truncate">Masuk sebagai Mitra</span>
                        </span>
                        <span className="block text-xs text-slate-500">
                          Kelola barang &amp; pesanan masuk
                        </span>
                      </span>
                    </button>

                    <div className="border-t border-slate-100 pt-1.5 mt-1.5">
                      <div className="px-2.5 pb-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Daftar Baru dengan Gmail
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 px-1 pb-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAuthMenuOpen(false);
                            onOpenAuthModal('signup', 'customer');
                          }}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <GoogleGlyph className="w-3.5 h-3.5" />
                          <span>Daftar Penyewa</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAuthMenuOpen(false);
                            onOpenAuthModal('signup', 'partner');
                          }}
                          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors cursor-pointer"
                        >
                          <GoogleGlyph className="w-3.5 h-3.5" />
                          <span>Daftar Mitra</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Mobile Navigation Bar (inside sticky header so bottom watermarks never cover it) */}
        <nav
          aria-label="Navigasi ponsel"
          className="md:hidden border-t border-slate-100 bg-white/95"
        >
          <div
            className={`grid ${
              visibleItems.length === 1
                ? 'grid-cols-1'
                : visibleItems.length === 3
                  ? 'grid-cols-3'
                  : visibleItems.length === 4
                    ? 'grid-cols-4'
                    : 'grid-cols-2'
            }`}
          >
            {visibleItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 text-xs transition-colors cursor-pointer border-b-2 ${
                    item.active
                      ? 'text-teal-700 border-teal-700 font-semibold bg-teal-50/40'
                      : 'text-slate-600 border-transparent font-medium hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>
    </>
  );
};
