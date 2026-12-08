import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Bell,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  FolderSync,
  Home,
  Plus,
  RotateCcw,
  Sparkles,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useRewards } from '../context/RewardsContext';

const PRIMARY_NAV = [
  { to: '/', label: 'Home', icon: Home, exact: true },
  { to: '/memberships', label: 'Memberships', icon: CreditCard, exact: false },
  { to: '/activity', label: 'Activity', icon: Activity, exact: false },
  { to: '/reminders', label: 'Reminders', icon: Bell, exact: false },
  { to: '/settings', label: 'Profile', icon: UserCheck, exact: false },
];

const SECONDARY_SHORTCUTS = [
  { to: '/vouchers', label: 'Vouchers & Perks', icon: Ticket },
  { to: '/valuation', label: 'Points Valuation', icon: TrendingUp },
  { to: '/family', label: 'Family Profiles', icon: Users },
  { to: '/sync', label: 'Sync & Import', icon: FolderSync },
  { to: '/assistant', label: 'Rewards Q&A', icon: Sparkles },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    mode,
    setMode,
    resetDemoVault,
    db,
    preferences,
    attentionItems,
    openMembershipModal,
    toasts,
    dismissToast,
  } = useRewards();
  const location = useLocation();

  const urgentCount = attentionItems.filter((i) => i.daysRemaining <= 45).length;

  const toggleMaskNumbers = async () => {
    await db.preferences.put({
      ...preferences,
      maskSensitiveNumbers: !preferences.maskSensitiveNumbers,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col md:flex-row">
      {/* Desktop / Tablet Navigation Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-border z-30">
        <div className="px-6 py-5 border-b border-border flex items-center justify-between">
          <NavLink to="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-navy flex items-center justify-center text-teal-light shadow-sm">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-navy leading-none">
                Rewards Hub
              </div>
              <div className="text-[11px] font-medium text-ink-muted mt-1">
                Personal Command Centre
              </div>
            </div>
          </NavLink>
        </div>

        <div className="px-4 py-4 flex-1 overflow-y-auto space-y-6">
          <div>
            <button
              id="sidebar-quick-add-membership"
              type="button"
              onClick={() => openMembershipModal()}
              className="rh-btn-primary w-full justify-center"
            >
              <Plus className="w-4 h-4" />
              <span>Add Membership</span>
            </button>
          </div>

          <nav aria-label="Primary Navigation" className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Core Sections
            </div>
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = item.exact
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-navy text-white'
                      : 'text-ink-secondary hover:bg-canvas-subtle hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.to === '/reminders' && urgentCount > 0 && (
                    <span
                      className={`px-2 py-0.5 text-xs rounded-full tabular-nums ${
                        isActive ? 'bg-amber text-white' : 'bg-amber-tint text-amber-dark'
                      }`}
                    >
                      {urgentCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <nav aria-label="Tools & Hubs" className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Management Hubs
            </div>
            {SECONDARY_SHORTCUTS.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname.startsWith(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-tint text-teal-dark font-semibold'
                      : 'text-ink-secondary hover:bg-canvas-subtle hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Vault switcher footer on desktop */}
        <div className="p-4 border-t border-border bg-canvas/60 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Active Dataset
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-canvas-subtle border border-border">
            <button
              id="desktop-mode-personal"
              type="button"
              onClick={() => setMode('personal')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                mode === 'personal'
                  ? 'bg-white text-navy shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Personal Vault
            </button>
            <button
              id="desktop-mode-demo"
              type="button"
              onClick={() => setMode('demo')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all ${
                mode === 'demo'
                  ? 'bg-amber-tint text-amber-dark shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Demo Mode
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-dvh">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-canvas/90 backdrop-blur-md border-b border-border pt-safe">
          {mode === 'demo' && (
            <div className="bg-amber-tint border-b border-amber/20 px-4 py-2 text-xs text-amber-dark flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium">
                <strong className="font-bold uppercase tracking-wide mr-1.5">Demo Mode:</strong>
                Showing sample loyalty accounts & expiry batches. Your Personal Vault remains separate.
              </div>
              <div className="flex items-center gap-2">
                <button
                  id="banner-reset-demo"
                  type="button"
                  onClick={resetDemoVault}
                  className="inline-flex items-center gap-1 underline font-semibold hover:text-ink"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Demo
                </button>
                <button
                  id="banner-switch-personal"
                  type="button"
                  onClick={() => setMode('personal')}
                  className="rounded-lg bg-navy px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-light"
                >
                  Switch to Personal Vault
                </button>
              </div>
            </div>
          )}

          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <NavLink to="/" className="flex md:hidden items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-navy flex items-center justify-center text-teal-light">
                <Compass className="w-4 h-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-navy">Rewards Hub</span>
            </NavLink>

            {/* Desktop secondary quick bar */}
            <div className="hidden md:flex items-center gap-2 text-xs text-ink-secondary">
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  mode === 'demo' ? 'bg-amber' : 'bg-teal'
                }`}
              />
              <span>
                {mode === 'demo'
                  ? 'Interactive Demo Sandbox (Local IndexedDB)'
                  : 'Private Personal Vault (100% Local IndexedDB)'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Mobile mode toggle */}
              <button
                id="header-toggle-mode"
                type="button"
                onClick={() => setMode(mode === 'personal' ? 'demo' : 'personal')}
                className={`md:hidden px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  mode === 'demo'
                    ? 'bg-amber-tint border-amber/30 text-amber-dark'
                    : 'bg-white border-border text-navy'
                }`}
              >
                {mode === 'demo' ? 'Demo Data' : 'Personal'}
              </button>

              <button
                id="header-toggle-privacy-mask"
                type="button"
                onClick={toggleMaskNumbers}
                title={
                  preferences.maskSensitiveNumbers
                    ? 'Show full membership numbers'
                    : 'Mask membership numbers'
                }
                className="p-2 rounded-xl text-ink-secondary hover:bg-canvas-subtle hover:text-ink transition-colors"
                aria-label="Toggle membership number privacy masking"
              >
                {preferences.maskSensitiveNumbers ? (
                  <EyeOff className="w-4 h-4 text-teal-dark" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>

              <NavLink
                id="header-sync-centre-link"
                to="/sync"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-teal text-white'
                      : 'bg-white border border-border text-ink hover:bg-canvas-subtle'
                  }`
                }
              >
                <FolderSync className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sync & Import</span>
              </NavLink>

              <NavLink
                id="header-assistant-link"
                to="/assistant"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-navy text-white'
                      : 'bg-navy-tint text-navy hover:bg-navy hover:text-white'
                  }`
                }
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ask Hub</span>
              </NavLink>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 pb-28 md:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (5 Primary Sections) */}
      <nav
        aria-label="Mobile Primary Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border pb-safe"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-navy' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <div
                  className={`relative px-3 py-1 rounded-full transition-colors ${
                    isActive ? 'bg-navy-tint text-navy' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.to === '/reminders' && urgentCount > 0 && (
                    <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {urgentCount}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Toast Feedback Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role="status"
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl shadow-elevated border text-xs font-semibold ${
                toast.tone === 'warning'
                  ? 'bg-amber-tint border-amber/30 text-amber-dark'
                  : toast.tone === 'info'
                  ? 'bg-navy text-white border-navy-light'
                  : 'bg-white border-teal/30 text-ink'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="opacity-70 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
