import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Lock, Sparkles, X } from 'lucide-react';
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
}

export function WelcomeHub({
  onAdminGoogleSignIn,
  onAdminIdSignIn,
  adminAuthLoading,
  adminAuthError,
  onStudentAuthenticated,
  hasAdminProfile,
  onEnterAdmin,
}: WelcomeHubProps) {
  const [interests, setInterests] = useState<InterestDTO[]>([]);
  const [schools, setSchools] = useState<PublicSchoolOption[]>([]);
  const [showAdminModal, setShowAdminModal] = useState(false);

  // Registration Form State (requires Email)
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [grade, setGrade] = useState('5');
  const [primaryInterestId, setPrimaryInterestId] = useState('');
  const [enjoymentNote, setEnjoymentNote] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');

  // Returning Student Login (requires Email + Student ID)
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
        if (ints[0]) setPrimaryInterestId(String(ints[0].id));
        if (schs[0]) setSchoolId(String(schs[0].id));
      })
      .catch(() => {});
  }, []);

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
          primaryInterestId: Number(primaryInterestId),
          enjoymentNote,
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

  return (
    <div className="min-h-screen bg-[#F6FAF7] text-[#1E4634] flex flex-col">
      {/* Clean Student-First Top Bar (no prominent Admin button) */}
      <header className="sticky top-0 z-30 bg-[#F6FAF7]/95 backdrop-blur-sm border-b border-[#C8DFD2]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <span className="font-serif text-xl font-medium tracking-tight text-[#1E4634] whitespace-nowrap shrink-0">
            ARVORA.20
          </span>
          <nav className="flex items-center gap-6 text-sm font-medium text-[#4B6E5C]">
            <button
              onClick={scrollToInterests}
              className="hover:text-[#1E4634] cursor-pointer whitespace-nowrap"
            >
              Explore Interests
            </button>
            <button
              onClick={() => document.getElementById('auth-forms')?.scrollIntoView({ behavior: 'smooth' })}
              className="hover:text-[#1E4634] cursor-pointer whitespace-nowrap"
            >
              Register & Login
            </button>
            {hasAdminProfile && (
              <button
                onClick={onEnterAdmin}
                className="px-3.5 py-1.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Console
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Welcome Hero + Registration & Student Login Forms */}
      <section id="auth-forms" className="max-w-7xl mx-auto w-full px-5 sm:px-8 pt-10 pb-14 lg:pt-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-medium text-[#3A7D5C] mb-2">
            For minds yet to awaken · Discover · Explore · Grow
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#1E4634] leading-tight mb-3">
            Welcome to ARVORA.20
          </h1>
          <p className="text-sm sm:text-base text-[#4B6E5C] leading-relaxed">
            Every child has something special they love doing! Register below to explore your interests with pictures, learn from top YouTube channels, and discover events near your school.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start max-w-6xl mx-auto">
          {/* LEFT: Student Registration Form */}
          <div className="lg:col-span-7 bg-white border border-[#C8DFD2] rounded-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 border-b border-[#E5F2EB] pb-4 mb-5">
              <div>
                <h2 className="font-serif text-2xl text-[#1E4634]">New Student Registration</h2>
                <p className="text-xs text-[#4B6E5C] mt-0.5">
                  Simple and easy for Grades 5 to 9 — join in one minute!
                </p>
              </div>
              <Sparkles className="w-5 h-5 text-[#3A7D5C] shrink-0" />
            </div>

            <form onSubmit={handleStudentRegister} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Write your name here"
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="student or parent email"
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Your School *
                  </label>
                  <select
                    required
                    value={schoolId}
                    onChange={(e) => setSchoolId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name} ({s.cityVillage})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Your Class (Grade) *
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  >
                    {[5, 6, 7, 8, 9].map((g) => (
                      <option key={g} value={String(g)}>
                        Class {g} (Grade {g})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    What do you like doing most? (You can change or add more later!) *
                  </label>
                  <select
                    required
                    value={primaryInterestId}
                    onChange={(e) => setPrimaryInterestId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  >
                    {interests.map((item) => (
                      <option key={item.id} value={String(item.id)}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Tell us one thing you enjoy making, playing, or learning (optional)
                  </label>
                  <input
                    type="text"
                    value={enjoymentNote}
                    onChange={(e) => setEnjoymentNote(e.target.value)}
                    placeholder="Example: Drawing birds, playing football, reading stories..."
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Parent or Teacher Name (optional)
                  </label>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Optional guardian name"
                    className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentGranted}
                  onChange={(e) => setConsentGranted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#3A7D5C]"
                />
                <span className="text-xs text-[#1E4634] leading-relaxed">
                  My parent or teacher says it is okay to join ARVORA.20 and explore my interests safely.
                </span>
              </label>

              {regError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                disabled={regLoading}
                className="w-full inline-flex items-center justify-center gap-2 py-3 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <span>{regLoading ? 'Creating your space...' : 'Register & Explore Interests'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* RIGHT: Student Login ONLY (Email + Student ID) */}
          <div className="lg:col-span-5 bg-white border border-[#C8DFD2] rounded-2xl p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-serif text-2xl text-[#1E4634]">Student Login</h2>
              <p className="text-xs text-[#4B6E5C] mt-0.5">
                Already registered? Enter your email and Student ID to open your space.
              </p>
            </div>

            <form onSubmit={handleStudentLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                  Your Student ID *
                </label>
                <input
                  type="text"
                  required
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="Example: ARV-STU-2001"
                  className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm font-mono focus:outline-none focus:border-[#3A7D5C]"
                />
                <p className="text-[11px] text-[#4B6E5C] mt-1.5">
                  After login, pick any interest and tap <strong>Learn</strong> to watch the best YouTube channels and find events near your school.
                </p>
              </div>

              {stuLoginError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]">
                  {stuLoginError}
                </div>
              )}

              <button
                type="submit"
                disabled={stuLoginLoading}
                className="w-full py-3 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                {stuLoginLoading ? 'Opening your space...' : 'Open My Student Space'}
              </button>
            </form>

            <div className="pt-4 border-t border-[#E5F2EB] flex items-center gap-2 text-xs text-[#4B6E5C]">
              <CheckCircle2 className="w-4 h-4 text-[#3A7D5C] shrink-0" />
              <span>Your hobbies are safe and private — no marks or rankings.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Photo-Rich Student Interests Section (5th-Class Friendly!) */}
      <section id="welcome-interests" className="max-w-7xl mx-auto w-full px-5 sm:px-8 py-14 border-t border-[#C8DFD2]">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-medium text-[#3A7D5C] mb-2">Look & Pick What Excites You</p>
          <h2 className="font-serif text-3xl sm:text-4xl text-[#1E4634] mb-3">
            Explore Interests Through Pictures
          </h2>
          <p className="text-sm text-[#4B6E5C]">
            Click any picture card below to pick it in your registration form — you can always explore more than one!
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {interests.map((item) => {
            const isSelected = String(item.id) === primaryInterestId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPrimaryInterestId(String(item.id));
                  document.getElementById('auth-forms')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`text-left bg-white rounded-2xl border overflow-hidden transition-all cursor-pointer group ${
                  isSelected
                    ? 'border-[#3A7D5C] ring-2 ring-[#3A7D5C]/25'
                    : 'border-[#C8DFD2] hover:border-[#3A7D5C]'
                }`}
              >
                <div className="p-2.5 pb-0">
                  <EditorialImage
                    src={getInterestPhoto(item.slug)}
                    alt={item.name}
                    aspectClass="aspect-[4/3]"
                  />
                </div>
                <div className="p-5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-xl text-[#1E4634] group-hover:text-[#3A7D5C] transition-colors">
                      {item.name}
                    </h3>
                    {isSelected && (
                      <span className="text-xs font-medium text-[#3A7D5C] shrink-0">Picked</span>
                    )}
                  </div>
                  <p className="text-xs text-[#4B6E5C] leading-relaxed">
                    {getSimpleDescription(item.slug, item.description)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Footer with small subtle Admin Login button at bottom */}
      <footer className="bg-[#E5F2EB] border-t border-[#C8DFD2] py-8 mt-auto">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#4B6E5C]">
          <div className="flex items-center gap-3">
            <span className="font-serif text-base text-[#1E4634]">ARVORA.20</span>
            <span>· For minds yet to awaken · Discover · Explore · Grow</span>
          </div>
          <button
            type="button"
            onClick={() => setShowAdminModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#4B6E5C] hover:text-[#1E4634] border border-[#C8DFD2] hover:border-[#3A7D5C] bg-white/70 rounded-lg transition-colors cursor-pointer"
          >
            <Lock className="w-3 h-3" />
            <span>Admin Login</span>
          </button>
        </div>
      </footer>

      {/* Small Admin Login Modal (Email + Permanent Access ID or Google Sign-In) */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 bg-[#1E4634]/35 flex items-center justify-center p-4">
          <div className="bg-white border border-[#C8DFD2] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-2xl text-[#1E4634]">Admin Login</h2>
                <p className="text-xs text-[#4B6E5C] mt-0.5">
                  Authorized admins only — sign in with email and ID or Google.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="p-1 text-[#4B6E5C] hover:text-[#1E4634] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdminSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#1E4634] mb-1">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Enter your admin email"
                  className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1E4634] mb-1">
                  Admin Access ID *
                </label>
                <input
                  type="text"
                  required
                  value={adminAccessId}
                  onChange={(e) => setAdminAccessId(e.target.value)}
                  placeholder="Example: ARV-M1-XXXXXX"
                  className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm font-mono focus:outline-none focus:border-[#3A7D5C]"
                />
              </div>
              <button
                type="submit"
                disabled={adminAuthLoading}
                className="w-full py-2.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-60 text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                {adminAuthLoading ? 'Checking...' : 'Sign In with Email & ID'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-[#4B6E5C]">
              <div className="flex-1 h-px bg-[#E5F2EB]" />
              <span>or</span>
              <div className="flex-1 h-px bg-[#E5F2EB]" />
            </div>

            <button
              type="button"
              onClick={onAdminGoogleSignIn}
              disabled={adminAuthLoading}
              className="w-full py-2.5 bg-[#F1F8F4] hover:bg-[#E5F2EB] border border-[#C8DFD2] text-[#1E4634] text-sm font-medium rounded-lg cursor-pointer"
            >
              Sign In With Google
            </button>

            {adminAuthError && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]">
                {adminAuthError}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
