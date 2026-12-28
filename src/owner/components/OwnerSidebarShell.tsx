import { useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { OwnerPageKey, OwnerProfile } from '../types.ts';

interface OwnerSidebarShellProps {
  owner: OwnerProfile;
  activePage: OwnerPageKey;
  onNavigate: (page: OwnerPageKey) => void;
  onSignOut: () => Promise<void>;
  onOpenExistingSite: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  key: OwnerPageKey;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'users', label: 'User Management', icon: Users },
  { key: 'content', label: 'Content Management', icon: FileText },
  { key: 'messages', label: 'Messages', icon: MessageSquare },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export function OwnerSidebarShell({
  owner,
  activePage,
  onNavigate,
  onSignOut,
  onOpenExistingSite,
  children,
}: OwnerSidebarShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel = NAV_ITEMS.find((i) => i.key === activePage)?.label ?? 'Overview';

  const handleNav = (key: OwnerPageKey) => {
    onNavigate(key);
    setMobileOpen(false);
  };

  const sidebar = (
    <div className="flex flex-col h-full bg-[#0F2A21] text-white">
      <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
        <div className="min-w-0">
          <div className="text-sm font-semibold tracking-[0.18em] uppercase text-white">
            ARVORA
          </div>
          <div className="text-[11px] text-[#A3BDB2] truncate">Owner Portal</div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-[#A3BDB2] hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Owner Portal Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNav(item.key)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#FFFFFF] text-[#0F2A21]'
                  : 'text-[#C8DBD2] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="px-2 min-w-0">
          <div className="text-xs font-medium text-white truncate">{owner.fullName}</div>
          <div className="text-[11px] text-[#A3BDB2] truncate">{owner.email}</div>
        </div>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onOpenExistingSite}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-[#C8DBD2] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <span>Public Website</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#C8DBD2] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9F8] text-[#0F2A21] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebar}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebar}</div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#DCE5E0] px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#0F2A21] cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#52665D] flex items-center gap-2 truncate">
              <span>ARVORA Owner</span>
              <span aria-hidden="true">/</span>
              <span className="text-[#0F2A21] font-medium truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="hidden sm:block text-xs text-[#52665D] truncate">
            {owner.email}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1320px] mx-auto px-5 sm:px-8 py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
