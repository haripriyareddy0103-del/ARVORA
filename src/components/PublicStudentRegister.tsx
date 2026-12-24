import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { InterestDTO } from '../types.ts';

interface PublicSchoolInfo {
  id: number;
  schoolCode: string;
  registrationSlug: string;
  name: string;
  state: string;
  district: string;
  cityVillage: string;
  gradesCovered: string;
  status: string;
}

interface Props {
  schoolSlug: string;
  onNavigateHome: () => void;
}

export function PublicStudentRegister({ schoolSlug, onNavigateHome }: Props) {
  const [school, setSchool] = useState<PublicSchoolInfo | null>(null);
  const [interests, setInterests] = useState<InterestDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [fullName, setFullName] = useState('');
  const [grade, setGrade] = useState(6);
  const [age, setAge] = useState('');
  const [primaryInterestId, setPrimaryInterestId] = useState<number>(0);
  const [additionalIds, setAdditionalIds] = useState<number[]>([]);
  const [enjoymentNote, setEnjoymentNote] = useState('');
  const [exploreNote, setExploreNote] = useState('');
  const [aspirations, setAspirations] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmation, setConfirmation] = useState<{
    studentCode: string;
    schoolName: string;
    schoolCode: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const [schoolRes, intRes] = await Promise.all([
          fetch(`/api/public/schools/${encodeURIComponent(schoolSlug)}`),
          fetch('/api/public/interests'),
        ]);
        if (!schoolRes.ok) {
          const err = await schoolRes.json().catch(() => ({}));
          throw new Error(err.error || 'School registration link could not be found.');
        }
        const sData = await schoolRes.json();
        const iData = await intRes.json();
        if (!active) return;
        setSchool(sData.school);
        setInterests(iData.interests || []);
        if (iData.interests?.length) {
          setPrimaryInterestId(iData.interests[0].id);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load registration form.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [schoolSlug]);

  const toggleAdditional = (id: number) => {
    if (id === primaryInterestId) return;
    setAdditionalIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id].slice(0, 6)
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/register/${encodeURIComponent(schoolSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          grade: Number(grade),
          age: age ? Number(age) : null,
          primaryInterestId,
          additionalInterestIds: additionalIds.filter((id) => id !== primaryInterestId),
          enjoymentNote,
          exploreNote,
          aspirations,
          guardianName,
          guardianPhone,
          consentGranted,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete registration.');
      }
      setConfirmation({
        studentCode: data.studentCode,
        schoolName: data.schoolName,
        schoolCode: data.schoolCode,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Please check your entries and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6FAF7] text-[#1E4634] px-4 py-8 sm:py-12">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-sm text-[#4B6E5C] hover:text-[#1E4634] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to ARVORA.20</span>
          </button>
          <span className="font-serif text-lg tracking-tight text-[#1E4634]">ARVORA.20</span>
        </div>

        {loading ? (
          <div className="bg-white border border-[#C8DFD2] rounded-2xl p-8 space-y-4 animate-pulse">
            <div className="h-7 bg-[#E5F2EB] rounded w-2/3" />
            <div className="h-4 bg-[#E5F2EB] rounded w-1/2" />
            <div className="h-12 bg-[#F1F8F4] rounded mt-6" />
            <div className="h-12 bg-[#F1F8F4] rounded" />
          </div>
        ) : loadError ? (
          <div className="bg-white border border-[#C8DFD2] rounded-2xl p-8 text-center">
            <h1 className="font-serif text-2xl text-[#1E4634] mb-2">Registration link unavailable</h1>
            <p className="text-sm text-[#4B6E5C] mb-6">{loadError}</p>
            <button
              onClick={onNavigateHome}
              className="px-5 py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              Return Home
            </button>
          </div>
        ) : confirmation ? (
          <div className="bg-white border border-[#C8DFD2] rounded-2xl p-8 sm:p-10 text-center">
            <CheckCircle2 className="w-12 h-12 text-[#1E4634] mx-auto mb-4" strokeWidth={1.5} />
            <h1 className="font-serif text-3xl text-[#1E4634] mb-2">Welcome to ARVORA.20</h1>
            <p className="text-sm text-[#4B6E5C] max-w-md mx-auto mb-6">
              Your interest discovery profile has been safely linked to{' '}
              <strong className="text-[#1E4634]">{confirmation.schoolName}</strong>.
            </p>
            <div className="inline-block bg-[#F1F8F4] border border-[#C8DFD2] rounded-xl px-6 py-4 mb-6">
              <div className="text-xs text-[#4B6E5C] mb-1">Student ID</div>
              <div className="font-mono text-2xl font-medium text-[#1E4634] tabular-nums">
                {confirmation.studentCode}
              </div>
              <div className="text-xs text-[#4B6E5C] mt-1 font-mono">{confirmation.schoolCode}</div>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => {
                  setConfirmation(null);
                  setFullName('');
                  setEnjoymentNote('');
                  setExploreNote('');
                  setAspirations('');
                  setAdditionalIds([]);
                  setConsentGranted(false);
                }}
                className="px-5 py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Register Another Student
              </button>
              <button
                onClick={onNavigateHome}
                className="px-5 py-2.5 border border-[#C8DFD2] text-[#1E4634] text-sm font-medium rounded-lg cursor-pointer"
              >
                Visit Home Page
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#C8DFD2] rounded-2xl p-6 sm:p-10">
            <div className="border-b border-[#C8DFD2] pb-6 mb-6">
              <p className="text-xs text-[#4B6E5C] mb-2">
                {school?.schoolCode} · {school?.cityVillage}, {school?.district}, {school?.state}
              </p>
              <h1 className="font-serif text-3xl text-[#1E4634] leading-tight mb-2">
                Student Interest Registration
              </h1>
              <p className="text-sm text-[#4B6E5C]">
                Automatically linked to <span className="font-medium text-[#1E4634]">{school?.name}</span> (Grades {school?.gradesCovered}). Tell us what sparks your curiosity—interests can always grow and change over time.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Student Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter student name"
                    className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">Grade *</label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  >
                    {[5, 6, 7, 8, 9].map((g) => (
                      <option key={g} value={g}>
                        Grade {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    Age (optional)
                  </label>
                  <input
                    type="number"
                    min={8}
                    max={17}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 12"
                    className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                  Primary Interest *
                </label>
                <select
                  value={primaryInterestId}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setPrimaryInterestId(next);
                    setAdditionalIds((prev) => prev.filter((id) => id !== next));
                  }}
                  className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                >
                  {interests.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E4634] mb-2">
                  Other Interests You Would Like to Try (optional)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {interests.map((item) => {
                    const isPrimary = item.id === primaryInterestId;
                    const selected = additionalIds.includes(item.id);
                    return (
                      <button
                        type="button"
                        key={item.id}
                        disabled={isPrimary}
                        onClick={() => toggleAdditional(item.id)}
                        className={`px-3 py-2 text-left text-xs rounded-lg border transition-colors cursor-pointer ${
                          isPrimary
                            ? 'bg-[#3A7D5C] text-white border-[#3A7D5C] opacity-70 cursor-not-allowed'
                            : selected
                              ? 'bg-[#E5F2EB] text-[#1E4634] border-[#3A7D5C]'
                              : 'bg-white text-[#4B6E5C] border-[#C8DFD2] hover:border-[#3A7D5C]/40'
                        }`}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    What do you enjoy doing most outside regular textbooks?
                  </label>
                  <textarea
                    rows={2}
                    value={enjoymentNote}
                    onChange={(e) => setEnjoymentNote(e.target.value)}
                    placeholder="Drawing, building things, storytelling, observing plants..."
                    className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    What would you love to explore next?
                  </label>
                  <textarea
                    rows={2}
                    value={exploreNote}
                    onChange={(e) => setExploreNote(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                    A dream or aspiration you are curious about
                  </label>
                  <input
                    type="text"
                    value={aspirations}
                    onChange={(e) => setAspirations(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#C8DFD2] space-y-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[#1E4634]">
                  <ShieldCheck className="w-4 h-4 text-[#4B6E5C]" />
                  <span>Parent / Guardian Consent (DPDP Data Minimisation)</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                      Guardian Name (optional)
                    </label>
                    <input
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1E4634] mb-1.5">
                      Authorised Contact Number (optional)
                    </label>
                    <input
                      type="tel"
                      value={guardianPhone}
                      onChange={(e) => setGuardianPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-3 p-3.5 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGranted}
                    onChange={(e) => setConsentGranted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#1E4634]"
                  />
                  <span className="text-xs text-[#1E4634]/90 leading-relaxed">
                    Parent/guardian or authorised school representative confirms permission to record this interest profile strictly for guided discovery within ARVORA.20. Student profiles are never made public.
                  </span>
                </label>
              </div>

              {submitError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Saving registration...' : 'Complete Student Registration'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
