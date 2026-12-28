import { useState } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  Compass,
  FileBarChart2,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Route,
  Settings,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { ProfileDTO } from '../types.ts';
import { ROLE_LABELS } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { AdminDashboard } from './AdminDashboard.tsx';
import { SchoolsModule } from './SchoolsModule.tsx';
import { ConnectedModules } from './ConnectedModules.tsx';

const SIDEBAR_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'schools', label: 'Schools', icon: Building2 },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'interests', label: 'Interests', icon: Sparkles },
  { id: 'journeys', label: 'Learning Journeys', icon: Route },
  { id: 'resources', label: 'Resources Library', icon: BookOpen },
  { id: 'activities', label: 'Activities', icon: CalendarDays },
  { id: 'opportunities', label: 'Opportunities', icon: Compass },
  { id: 'team', label: 'Team Management', icon: UserCheck },
  { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

interface AdminShellProps {
  profile: ProfileDTO;
  onSignOut: () => Promise<void>;
  onVisitPublicSite: () => void;
  onOpenPublicRegister: (slug: string) => void;
}

export function AdminShell({
  profile,
  onSignOut,
  onVisitPublicSite,
  onOpenPublicRegister,
}: AdminShellProps) {
  const isSchoolAdmin = profile.role === 'school_coordinator';
  const [section, setSection] = useState<string>(isSchoolAdmin ? 'schools' : 'dashboard');
  const [selectedSchoolId, setSelectedSchoolId] = useState<number | null>(
    isSchoolAdmin ? profile.assignedSchoolId ?? null : null
  );
  const [showAddSchoolSignal, setShowAddSchoolSignal] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const canWriteSchools = profile.role === 'super_admin';
  const visibleSidebarItems = isSchoolAdmin
    ? SIDEBAR_ITEMS.filter((item) =>
        ['schools', 'students', 'activities', 'opportunities'].includes(item.id)
      )
    : SIDEBAR_ITEMS;

  const handleExportCsv = async (type: 'schools' | 'students') => {
    try {
      const res = await authFetch(`/api/reports/export.csv?type=${type}`);
      if (!res.ok) throw new Error('Could not export report.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `arvora20-${type}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Downloaded arvora20-${type}.csv`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const navigateSection = (next: string) => {
    setSection(next);
    if (next !== 'schools') setSelectedSchoolId(null);
    setMobileOpen(false);
  };

  const activeLabel = SIDEBAR_ITEMS.find((i) => i.id === section)?.label || 'Dashboard';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#E5F2EB] text-[#1E4634] border-r border-[#C8DFD2]">
      <div className="h-16 px-6 flex items-center justify-between border-b border-[#C8DFD2]">
        <button
          onClick={onVisitPublicSite}
          className="font-serif text-xl tracking-tight text-[#1E4634] cursor-pointer"
        >
          ARVORA.20
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-[#4B6E5C] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {visibleSidebarItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigateSection(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#3A7D5C] text-white'
                  : 'text-[#1E4634]/85 hover:bg-[#D5E9DD] hover:text-[#1E4634]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{item.id === 'schools' && isSchoolAdmin ? 'My School' : item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#C8DFD2] space-y-3">
        <div className="px-2">
          <div className="text-xs font-medium text-[#1E4634] truncate">{profile.fullName}</div>
          <div className="text-[11px] text-[#3A7D5C] font-medium truncate">
            {isSchoolAdmin
              ? `School Admin · ${profile.assignedSchoolName || 'Assigned School'}`
              : profile.isMainAdmin
                ? `Main Admin (Slot ${profile.mainAdminSlot ?? 1} of 2)`
                : ROLE_LABELS[profile.role] || 'Admin'}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onVisitPublicSite}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-[11px] bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-[#1E4634] rounded-lg cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Welcome Page</span>
          </button>
          <button
            onClick={onSignOut}
            className="inline-flex items-center justify-center px-3 py-2 text-[11px] bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-[#1E4634] rounded-lg cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6FAF7] text-[#1E4634] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/30"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-[#F6FAF7]/95 backdrop-blur-sm border-b border-[#C8DFD2] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#1E4634] cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#4B6E5C] truncate">
              <span>{isSchoolAdmin ? profile.assignedSchoolName || 'School Admin' : 'ARVORA.20 Admin'}</span>
              <span className="mx-2">/</span>
              <span className="text-[#1E4634] font-medium">{activeLabel}</span>
            </div>
          </div>

          <div className="text-xs text-[#4B6E5C] hidden sm:block truncate">
            {profile.email}
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-[1440px] w-full mx-auto">
          {section === 'dashboard' ? (
            <AdminDashboard
              onNavigateSection={navigateSection}
              onOpenSchool={(id) => {
                setSelectedSchoolId(id);
                setSection('schools');
              }}
              onTriggerAddSchool={() => {
                setSelectedSchoolId(null);
                setSection('schools');
                setShowAddSchoolSignal((c) => c + 1);
              }}
              onExportCsv={handleExportCsv}
            />
          ) : section === 'schools' ? (
            <SchoolsModule
              selectedSchoolId={selectedSchoolId}
              onSelectSchool={setSelectedSchoolId}
              showAddModalSignal={showAddSchoolSignal}
              canWrite={canWriteSchools}
              onNotify={notify}
              onOpenPublicRegister={onOpenPublicRegister}
            />
          ) : (
            <ConnectedModules
              section={section}
              profile={profile}
              onNotify={notify}
              onExportCsv={handleExportCsv}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#3A7D5C] text-white px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
