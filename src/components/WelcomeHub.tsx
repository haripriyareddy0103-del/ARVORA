import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Compass,
  Lock,
  Palette,
  PlayCircle,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type { InterestDTO } from '../types.ts';
import { EditorialImage } from './EditorialImage.tsx';
import { getInterestPhoto, getSimpleDescription } from '../lib/interestPhotos.ts';

interface PublicSchoolOption {
  id: number;
  schoolCode: string;
  name: string;
  cityVillage: string;
  district: string;
  state: string;
}

export interface StudentSessionData {
  token: string;
  student: {
    id: number;
    studentCode: string;
    fullName: string;
    email: string;
    grade: number;
    schoolName: string;
    schoolCityVillage: string;
    schoolDistrict: string;
    schoolState: string;
    primaryInterestId: number | null;
    primaryInterestName: string;
    interestIds: number[];
    selectedInterestNames: string[];
    selectedInterestSlugs: string[];
    enjoymentNote: string | null;
    exploreNote: string | null;
    aspirations: string | null;
    journeyStage: string;
  };
}

interface WelcomeHubProps {
  onAdminGoogleSignIn: () => Promise<void>;
  onAdminIdSignIn: (email: string, accessId: string) => Promise<void>;
  adminAuthLoading: boolean;
  adminAuthError: string;
  onStudentAuthenticated: (session: StudentSessionData) => void;
  hasAdminProfile: boolean;
  onEnterAdmin: () => void;
  onOpenOwnerPortal: () => void;
}

type InterestTheme = {
  cardBg: string;
  border: string;
  ring: string;
  accentText: string;
  bar: string;
};

const INTEREST_THEMES: InterestTheme[] = [
  {
    cardBg: 'bg-[#FFF5EC]',
    border: 'border-[#FCD7B6] hover:border-[#F97316]',
    ring: 'ring-2 ring-[#F97316]/35 border-[#F97316]',
    accentText: 'text-[#C2410C]',
    bar: 'bg-[#F97316]',
  },
  {
    cardBg: 'bg-[#EFF8FF]',
    border: 'border-[#BFE0FA] hover:border-[#0284C7]',
    ring: 'ring-2 ring-[#0284C7]/35 border-[#0284C7]',
    accentText: 'text-[#0369A1]',
    bar: 'bg-[#0284C7]',
  },
  {
    cardBg: 'bg-[#ECFDF5]',
    border: 'border-[#B2EBD0] hover:border-[#059669]',
    ring: 'ring-2 ring-[#059669]/35 border-[#059669]',
    accentText: 'text-[#047857]',
    bar: 'bg-[#10B981]',
  },
  {
    cardBg: 'bg-[#FEFCE8]',
    border: 'border-[#FDE68A] hover:border-[#D97706]',
    ring: 'ring-2 ring-[#D97706]/35 border-[#D97706]',
    accentText: 'text-[#B45309]',
    bar: 'bg-[#F59E0B]',
  },
  {
    cardBg: 'bg-[#F5F3FF]',
    border: 'border-[#DDD6FE] hover:border-[#7C3AED]',
    ring: 'ring-2 ring-[#7C3AED]/35 border-[#7C3AED]',
    accentText: 'text-[#6D28D9]',
    bar: 'bg-[#7C3AED]',
  },
  {
    cardBg: 'bg-[#FFF1F2]',
    border: 'border-[#FECDD3] hover:border-[#E11D48]',
    ring: 'ring-2 ring-[#E11D48]/35 border-[#E11D48]',
    accentText: 'text-[#BE123C]',
    bar: 'bg-[#F43F5E]',
  },
];

type GroupKey = 'all' | 'creative' | 'science' | 'stories' | 'active' | 'people';

const INTEREST_GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: 'all', label: 'All Fun Topics' },
  { key: 'creative', label: 'Art & Music' },
  { key: 'science', label: 'Building & Design' },
  { key: 'stories', label: 'Stories & History' },
  { key: 'active', label: 'Sports & Nature' },
  { key: 'people', label: 'Ideas & Kindness' },
];

function classifyInterest(slug: string): GroupKey {
  if (
    ['drawing-painting', 'art-creativity', 'music', 'dance-performance', 'photography'].includes(
      slug
    )
  ) {
    return 'creative';
  }
  if (['making-building', 'design'].includes(slug)) {
    return 'science';
  }
  if (['writing-storytelling', 'reading-literature', 'history-culture'].includes(slug)) {
    return 'stories';
  }
  if (['sports', 'nature-exploration'].includes(slug)) {
    return 'active';
  }
  return 'people';
}

export function WelcomeHub({
  onAdminGoogleSignIn,
  onAdminIdSignIn,
  adminAuthLoading,
  adminAuthError,
  onStudentAuthenticated,
  hasAdminProfile,
  onEnterAdmin,
  onOpenOwnerPortal,
}: WelcomeHubProps) {
  const [interests, setInterests] = useState<InterestDTO[]>([]);
  const [schools, setSchools] = useState<PublicSchoolOption[]>([]);
  const [showAdminModal, setShowAdminModal] = useState(false);

  // Login FIRST by default; Registration toggled via small button below login form
  const [authView, setAuthView] = useState<'login' | 'register'>('login');
  const [activeGroup, setActiveGroup] = useState<GroupKey>('all');
  const [pickedInterestId, setPickedInterestId] = useState<number | null>(null);

  // Simple Student Registration State (removed "what do you like most" & "tell us one thing")
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [schoolId, setSchoolId] = useState('');
  const [grade, setGrade] = useState('5');
  const [guardianName, setGuardianName] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');

  // Returning Student Login (Email + Student ID)
  const [loginEmail, setLoginEmail] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [stuLoginLoading, setStuLoginLoading] = useState(false);
  const [stuLoginError, setStuLoginError] = useState('');

  // Subtle Admin Login Modal (Email + Access ID or Google Sign-In)
  const [adminEmail, setAdminEmail] = useState('');
  const [adminAccessId, setAdminAccessId] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/public/interests').then((r) => r.json()),
      fetch('/api/public/schools-list').then((r) => r.json()),
    ])
      .then(([intData, schData]) => {
        const ints: InterestDTO[] = intData.interests || [];
        const schs: PublicSchoolOption[] = schData.schools || [];
        setInterests(ints);
        setSchools(schs);
        if (schs[0]) setSchoolId(String(schs[0].id));
      })
      .catch(() => {});
  }, []);

  const districtOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of schools) {
      if (s.district?.trim()) set.add(s.district.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schools]);

  const filteredSchools = useMemo(() => {
    if (selectedDistrict === 'All') return schools;
    return schools.filter((s) => s.district.trim() === selectedDistrict);
  }, [schools, selectedDistrict]);

  const filteredInterests = useMemo(() => {
    if (activeGroup === 'all') return interests;
    return interests.filter((item) => classifyInterest(item.slug) === activeGroup);
  }, [interests, activeGroup]);

  const previewPhotos = useMemo(() => {
    if (interests.length >= 3) {
      return interests.slice(0, 3);
    }
    return [
      { id: -1, name: 'Drawing & Art', slug: 'drawing-painting' },
      { id: -2, name: 'Music & Dance', slug: 'music' },
      { id: -3, name: 'Making & Building', slug: 'making-building' },
    ];
  }, [interests]);

  const pickedInterest = useMemo(
    () => interests.find((i) => i.id === pickedInterestId) ?? null,
    [interests, pickedInterestId]
  );

  const handleStudentRegister = async (e: FormEvent) => {
    e.preventDefault();
    setRegError('');
    setRegLoading(true);
    try {
      const res = await fetch('/api/public/student-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email: regEmail,
          schoolId: Number(schoolId),
          grade: Number(grade),
          primaryInterestId: pickedInterestId,
          guardianName,
          consentGranted,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not register right now.');
      onStudentAuthenticated({
        token: json.studentToken,
        student: json.student,
      });
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Please check all fields and try again.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleStudentLogin = async (e: FormEvent) => {
    e.preventDefault();
    setStuLoginError('');
    setStuLoginLoading(true);
    try {
      const res = await fetch('/api/public/student-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, studentCode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not sign in.');
      onStudentAuthenticated({
        token: json.studentToken,
        student: json.student,
      });
    } catch (err) {
      setStuLoginError(err instanceof Error ? err.message : 'Please check your email and Student ID.');
    } finally {
      setStuLoginLoading(false);
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onAdminIdSignIn(adminEmail, adminAccessId);
  };

  const scrollToInterests = () => {
    document.getElementById('welcome-interests')?.scrollIntoView({ behavior: 'smooth' });
  };

  const openAuthSection = (view: 'login' | 'register') => {
    setAuthView(view);
    document.getElementById('auth-forms')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FFFBF2] text-[#1E293B] flex flex-col overflow-x-hidden">
      {/* Cheerful Top Navigation */}
      <header className="sticky top-0 z-30 bg-[#FFFBF2]/95 backdrop-blur-sm border-b border-[#F0E8D4]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
            </span>
            <span className="font-sans text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap">
              ARVORA.20
            </span>
          </div>

          <nav className="flex items-center gap-4 sm:gap-6 text-sm font-semibold text-[#475569]">
            <button
              type="button"
              onClick={scrollToInterests}
              className="hover:text-[#0D9488] cursor-pointer whitespace-nowrap transition-colors"
            >
              Interests
            </button>
            <button
              type="button"
              onClick={() => openAuthSection('login')}
              className="px-4 py-1.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Login
            </button>
            {hasAdminProfile && (
              <button
                type="button"
                onClick={onEnterAdmin}
                className="px-3.5 py-1.5 bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold rounded-full whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Section: Friendly Visual Welcome + LOGIN FIRST Card */}
      <section
        id="auth-forms"
        className="relative overflow-hidden bg-gradient-to-br from-[#FFF4DC] via-[#FFFBF2] to-[#E8FAF8] border-b border-[#F0E8D4]"
      >
        <div className="max-w-7xl mx-auto w-full px-5 sm:px-8 py-10 lg:py-14 grid lg:grid-cols-12 gap-10 items-center">
          {/* LEFT: Kid-Friendly Welcome + Photo Preview Trio */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3 max-w-xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Grades 5 to 9 · Discover · Explore · Grow</span>
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-semibold text-[#0F172A] leading-[1.08]">
                Find what makes you smile &amp; shine.
              </h1>
              <p className="text-base sm:text-lg text-[#475569] leading-relaxed">
                Pick fun hobbies with pictures, watch great YouTube learning channels, and discover events happening near your school!
              </p>
            </div>

            {/* Colorful Layered Photo Showcase Preview */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-xl pt-2">
              {previewPhotos.map((item, idx) => {
                const accents = [
                  'bg-[#FFEDD5] border-[#FDBA74] text-[#C2410C]',
                  'bg-[#CCFBF1] border-[#5EEAD4] text-[#0F766E]',
                  'bg-[#EDE9FE] border-[#C4B5FD] text-[#6D28D9]',
                ];
                const tilts = ['-rotate-1', 'translate-y-2', 'rotate-1'];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={scrollToInterests}
                    className={`rounded-2xl border-2 p-2 pb-3 text-left transition-transform hover:-translate-y-1 cursor-pointer ${accents[idx]} ${tilts[idx]}`}
                  >
                    <EditorialImage
                      src={getInterestPhoto(item.slug)}
                      alt={item.name}
                      aspectClass="aspect-[4/3]"
                    />
                    <div className="mt-2 px-1 text-[11px] sm:text-xs font-bold leading-tight truncate">
                      {item.name}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={scrollToInterests}
              className="inline-flex items-center gap-2 text-sm font-bold text-[#0F766E] hover:text-[#EA580C] transition-colors cursor-pointer"
            >
              <span>Look at all interest pictures below</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* RIGHT: LOGIN FIRST (with small Register link button directly below!) */}
          <div className="lg:col-span-5">
            <div className="bg-white border-2 border-[#BCEAE5] rounded-3xl p-6 sm:p-8 shadow-sm">
              {authView === 'login' ? (
                <div className="space-y-5">
                  <div className="space-y-1">
                    <h2 className="font-sans text-2xl font-extrabold text-[#0F172A]">
                      Student Login
                    </h2>
                    <p className="text-sm text-[#64748B]">
                      Enter your email and Student ID to open your fun space.
                    </p>
                  </div>

                  <form onSubmit={handleStudentLogin} className="space-y-4">
                    <div>
                      <label
                        htmlFor="stu-login-email"
                        className="block text-xs font-bold text-[#334155] mb-1.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="stu-login-email"
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-4 py-3 bg-[#F0FDFA] border-2 border-[#CCFBF1] rounded-xl text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="stu-login-code"
                        className="block text-xs font-bold text-[#334155] mb-1.5"
                      >
                        Your Student ID
                      </label>
                      <input
                        id="stu-login-code"
                        type="text"
                        required
                        value={studentCode}
                        onChange={(e) => setStudentCode(e.target.value)}
                        placeholder="ARV-STU-2001"
                        className="w-full px-4 py-3 bg-[#F0FDFA] border-2 border-[#CCFBF1] rounded-xl text-sm font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>

                    {stuLoginError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs font-medium text-[#BE123C]"
                      >
                        {stuLoginError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={stuLoginLoading}
                      className="w-full inline-flex items-center justify-center gap-2 py-3.5 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      <span>{stuLoginLoading ? 'Opening your space...' : 'Log In & Start Exploring'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  {/* Small link-button below Login form for Registration */}
                  <div className="pt-4 border-t border-[#E2E8F0] text-center">
                    <span className="text-xs text-[#64748B]">First time here? </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRegError('');
                        setAuthView('register');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#EA580C] hover:text-[#C2410C] underline underline-offset-4 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Register as a new student</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-sans text-2xl font-extrabold text-[#0F172A]">
                      Quick Registration
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Super easy! Fill in 4 quick details to get your Student ID.
                    </p>
                  </div>

                  {pickedInterest && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-xs font-semibold text-[#92400E]">
                      <span className="truncate">Picked interest: {pickedInterest.name}</span>
                      <button
                        type="button"
                        onClick={() => setPickedInterestId(null)}
                        className="text-[#B45309] hover:text-[#78350F] cursor-pointer"
                        aria-label="Clear picked interest"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleStudentRegister} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="stu-reg-name"
                        className="block text-xs font-bold text-[#334155] mb-1"
                      >
                        Your Full Name *
                      </label>
                      <input
                        id="stu-reg-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Write your name"
                        className="w-full px-3.5 py-2.5 bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-xl text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="stu-reg-email"
                        className="block text-xs font-bold text-[#334155] mb-1"
                      >
                        Email Address *
                      </label>
                      <input
                        id="stu-reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="student or parent email"
                        className="w-full px-3.5 py-2.5 bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-xl text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="stu-reg-district"
                          className="block text-xs font-bold text-[#334155] mb-1"
                        >
                          District (Telangana)
                        </label>
                        <select
                          id="stu-reg-district"
                          value={selectedDistrict}
                          onChange={(e) => {
                            const nextDist = e.target.value;
                            setSelectedDistrict(nextDist);
                            const nextList =
                              nextDist === 'All'
                                ? schools
                                : schools.filter((s) => s.district.trim() === nextDist);
                            setSchoolId(nextList[0] ? String(nextList[0].id) : '');
                          }}
                          className="w-full px-3 py-2.5 bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-xl text-sm text-[#0F172A] focus:outline-none focus:border-[#F59E0B]"
                        >
                          <option value="All">All Districts ({districtOptions.length})</option>
                          {districtOptions.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="stu-reg-grade"
                          className="block text-xs font-bold text-[#334155] mb-1"
                        >
                          Your Class *
                        </label>
                        <select
                          id="stu-reg-grade"
                          value={grade}
                          onChange={(e) => setGrade(e.target.value)}
                          className="w-full px-3 py-2.5 bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-xl text-sm text-[#0F172A] focus:outline-none focus:border-[#F59E0B]"
                        >
                          {[5, 6, 7, 8, 9].map((g) => (
                            <option key={g} value={String(g)}>
                              Class {g}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="stu-reg-school"
                        className="block text-xs font-bold text-[#334155] mb-1"
                      >
                        Your Government School *
                      </label>
                      <select
                        id="stu-reg-school"
                        required
                        value={schoolId}
                        onChange={(e) => setSchoolId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-xl text-sm text-[#0F172A] focus:outline-none focus:border-[#F59E0B]"
                      >
                        {filteredSchools.map((s) => (
                          <option key={s.id} value={String(s.id)}>
                            {s.name} ({s.district})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="stu-reg-guardian"
                        className="block text-xs font-bold text-[#334155] mb-1"
                      >
                        Parent or Teacher Name (optional)
                      </label>
                      <input
                        id="stu-reg-guardian"
                        type="text"
                        value={guardianName}
                        onChange={(e) => setGuardianName(e.target.value)}
                        placeholder="Optional"
                        className="w-full px-3.5 py-2.5 bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-xl text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentGranted}
                        onChange={(e) => setConsentGranted(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0D9488]"
                      />
                      <span className="text-xs text-[#065F46] leading-snug">
                        My parent or teacher says it is okay to join ARVORA.20.
                      </span>
                    </label>

                    {regError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs font-medium text-[#BE123C]"
                      >
                        {regError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={regLoading}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                    >
                      <span>{regLoading ? 'Creating your space...' : 'Register & Start'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="pt-3 border-t border-[#E2E8F0] text-center">
                    <span className="text-xs text-[#64748B]">Already have a Student ID? </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStuLoginError('');
                        setAuthView('login');
                      }}
                      className="text-xs font-bold text-[#0D9488] hover:text-[#0F766E] underline underline-offset-4 cursor-pointer"
                    >
                      Back to Login
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Fun 3-Step Strip */}
      <section className="max-w-7xl mx-auto w-full px-5 sm:px-8 pt-12 pb-4">
        <div className="grid md:grid-cols-3 gap-4">
          <div className="flex items-center gap-4 p-5 rounded-2xl bg-[#EFF8FF] border border-[#BFDBFE]">
            <div className="w-11 h-11 rounded-xl bg-[#0284C7] text-white flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#0369A1]">Step 1</div>
              <div className="text-sm font-bold text-[#0F172A]">Log In or Register</div>
              <div className="text-xs text-[#475569]">Easy setup with zero exams or marks.</div>
            </div>
          </div>

          <div className="flex items-center gap-4 p-5 rounded-2xl bg-[#FFF5EC] border border-[#FED7AA]">
            <div className="w-11 h-11 rounded-xl bg-[#F97316] text-white flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#C2410C]">Step 2</div>
              <div className="text-sm font-bold text-[#0F172A]">Tap Pictures You Love</div>
              <div className="text-xs text-[#475569]">Choose art, music, sports, science &amp; more.</div>
            </div>
          </div>

          <div className="flex items-center gap-4 p-5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0]">
            <div className="w-11 h-11 rounded-xl bg-[#0D9488] text-white flex items-center justify-center shrink-0">
              <PlayCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">Step 3</div>
              <div className="text-sm font-bold text-[#0F172A]">Watch &amp; Join Events</div>
              <div className="text-xs text-[#475569]">Learn on YouTube and find nearby activities.</div>
            </div>
          </div>
        </div>
      </section>

      {/* Vibrant Designed Interests Picture Gallery */}
      <section id="welcome-interests" className="max-w-7xl mx-auto w-full px-5 sm:px-8 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7C3AED]">
              Visual Interest Explorer
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
              Tap Any Picture That Looks Fun!
            </h2>
            <p className="text-sm sm:text-base text-[#475569]">
              Every student has unique talents. Browse our colorful cards below—you can explore as many as you like inside your account.
            </p>
          </div>

          {/* Clean Category Filter Strip */}
          <div className="flex flex-wrap gap-2">
            {INTEREST_GROUPS.map((g) => {
              const active = activeGroup === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setActiveGroup(g.key)}
                  className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#0D9488] hover:text-[#0D9488]'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredInterests.map((item, index) => {
            const theme = INTEREST_THEMES[index % INTEREST_THEMES.length];
            const isPicked = pickedInterestId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPickedInterestId(item.id);
                  openAuthSection('register');
                }}
                className={`text-left rounded-3xl border-2 overflow-hidden transition-all duration-200 hover:-translate-y-1 cursor-pointer group flex flex-col ${theme.cardBg} ${
                  isPicked ? theme.ring : theme.border
                }`}
              >
                <div className="p-3 pb-0">
                  <div className="rounded-2xl overflow-hidden">
                    <EditorialImage
                      src={getInterestPhoto(item.slug)}
                      alt={item.name}
                      aspectClass="aspect-[4/3]"
                    />
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="font-sans text-lg font-extrabold text-[#0F172A]">
                      {item.name}
                    </h3>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      {getSimpleDescription(item.slug, item.description)}
                    </p>
                  </div>

                  <div className={`flex items-center justify-between text-xs font-bold ${theme.accentText}`}>
                    <span>{isPicked ? 'Selected for registration' : 'Explore this topic'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
                <div className={`h-1.5 w-full ${theme.bar}`} />
              </button>
            );
          })}
        </div>
      </section>

      {/* Friendly Footer with subtle bottom Admin Login + quiet Owner Portal link */}
      <footer className="bg-[#FFF4DC] border-t border-[#F0E8D4] py-8 mt-auto">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <div className="flex items-center gap-2.5">
            <span className="font-sans text-sm font-extrabold text-[#0F172A]">ARVORA.20</span>
            <span>· For minds yet to awaken · Discover · Explore · Grow</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenOwnerPortal}
              className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Owner Portal
            </button>
            <button
              type="button"
              onClick={() => setShowAdminModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] border border-[#E2D9C2] hover:border-[#0D9488] bg-white/80 rounded-full transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>Admin Login</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Small Admin Login Modal (Email + Access ID or Google Sign-In) */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-sans text-xl font-extrabold text-[#0F172A]">Admin Login</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  For Main Admins, Central Admins, and School Admins (2–3 per school).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdminSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Enter your admin email"
                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-sm focus:outline-none focus:border-[#0D9488]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Admin Access ID *
                </label>
                <input
                  type="text"
                  required
                  value={adminAccessId}
                  onChange={(e) => setAdminAccessId(e.target.value)}
                  placeholder="Example: HARI0825"
                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-sm font-mono focus:outline-none focus:border-[#0D9488]"
                />
              </div>
              <button
                type="submit"
                disabled={adminAuthLoading}
                className="w-full py-2.5 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-bold rounded-xl cursor-pointer"
              >
                {adminAuthLoading ? 'Checking...' : 'Sign In with Email & ID'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
              <div className="flex-1 h-px bg-[#E2E8F0]" />
              <span>or</span>
              <div className="flex-1 h-px bg-[#E2E8F0]" />
            </div>

            <button
              type="button"
              onClick={onAdminGoogleSignIn}
              disabled={adminAuthLoading}
              className="w-full py-2.5 bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] text-[#0F766E] text-sm font-bold rounded-xl cursor-pointer"
            >
              Sign In With Google
            </button>

            {adminAuthError && (
              <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C]">
                {adminAuthError}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
