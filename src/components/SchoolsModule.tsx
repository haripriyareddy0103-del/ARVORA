import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Plus,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { SchoolDTO, SchoolProfileDetailDTO } from '../types.ts';
import { SCHOOL_STATUSES } from '../types.ts';

interface Props {
  selectedSchoolId: number | null;
  onSelectSchool: (id: number | null) => void;
  showAddModalSignal: number;
  canWrite: boolean;
  onNotify: (msg: string) => void;
  onOpenPublicRegister: (slug: string) => void;
}

export function SchoolsModule({
  selectedSchoolId,
  onSelectSchool,
  showAddModalSignal,
  canWrite,
  onNotify,
  onOpenPublicRegister,
}: Props) {
  const [schools, setSchools] = useState<SchoolDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('All');
  const [districtFilter, setDistrictFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [showAddModal, setShowAddModal] = useState(false);
  const [detail, setDetail] = useState<SchoolProfileDetailDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [showVisitModal, setShowVisitModal] = useState(false);
  const [qrModal, setQrModal] = useState<{
    registrationUrl: string;
    schoolCode: string;
    schoolName: string;
    dataUrl: string;
    slug: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchSchools = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (stateFilter !== 'All') params.set('state', stateFilter);
      if (districtFilter !== 'All') params.set('district', districtFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      const res = await authFetch(`/api/schools?${params.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load schools.');
      setSchools(json.schools || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch schools.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchSchools, 180);
    return () => clearTimeout(t);
  }, [search, stateFilter, districtFilter, statusFilter]);

  useEffect(() => {
    if (showAddModalSignal > 0 && canWrite) {
      setShowAddModal(true);
    }
  }, [showAddModalSignal, canWrite]);

  const loadSchoolDetail = async (id: number) => {
    setDetailLoading(true);
    try {
      const res = await authFetch(`/api/schools/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Unable to load school profile.');
      setDetail(json);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not open school profile.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (selectedSchoolId) {
      loadSchoolDetail(selectedSchoolId);
    } else {
      setDetail(null);
    }
  }, [selectedSchoolId]);

  const openQrForSchool = async (school: SchoolDTO) => {
    try {
      const res = await authFetch(`/api/schools/${school.id}/qr`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Unable to generate QR code.');
      const dataUrl = await QRCode.toDataURL(json.registrationUrl, {
        width: 340,
        margin: 2,
        color: { dark: '#3A7D5C', light: '#FFFFFF' },
      });
      setQrModal({
        registrationUrl: json.registrationUrl,
        schoolCode: json.schoolCode,
        schoolName: json.schoolName,
        dataUrl,
        slug: school.registrationSlug,
      });
      setCopied(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not generate QR code.');
    }
  };

  const toggleFollowUp = async (school: SchoolDTO) => {
    try {
      const nextFlag = !school.followUpRequired;
      const nextStatus = nextFlag ? 'Follow-up Required' : 'Active';
      const res = await authFetch(`/api/schools/${school.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          followUpRequired: nextFlag,
          status: nextStatus,
        }),
      });
      if (!res.ok) throw new Error('Could not update follow-up status.');
      onNotify(nextFlag ? 'School flagged for follow-up.' : 'School marked active.');
      fetchSchools();
      if (selectedSchoolId === school.id) loadSchoolDetail(school.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const copyLink = async (url: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopied(true);
      onNotify('Registration link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (ok) {
          setCopied(true);
          onNotify('Registration link copied to clipboard.');
          setTimeout(() => setCopied(false), 2000);
          return;
        }
      } catch {
        // Fall through to manual prompt message
      }
      onNotify('Copy failed — please select and copy the URL manually.');
    }
  };

  const downloadQrPng = () => {
    if (!qrModal) return;
    const a = document.createElement('a');
    a.href = qrModal.dataUrl;
    a.download = `${qrModal.schoolCode}-qr.png`;
    a.click();
  };

  const states = ['All', ...Array.from(new Set(schools.map((s) => s.state))).sort()];
  const districts = [
    'All',
    ...Array.from(
      new Set(
        schools
          .filter((s) => stateFilter === 'All' || s.state === stateFilter)
          .map((s) => s.district)
      )
    ).sort(),
  ];

  // Add School Form State
  const [newSchool, setNewSchool] = useState({
    name: '',
    address: '',
    state: '',
    district: '',
    cityVillage: '',
    schoolType: 'Government',
    contactPerson: '',
    contactPhone: '',
    contactEmail: '',
    gradesCovered: '5–9',
    approxStrength: '150',
    firstVisitDate: '',
    status: 'Onboarding',
    followUpNotes: '',
    notes: '',
  });
  const [savingSchool, setSavingSchool] = useState(false);
  const [schoolFormError, setSchoolFormError] = useState('');

  const handleCreateSchool = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSchool(true);
    setSchoolFormError('');
    try {
      const res = await authFetch('/api/schools', {
        method: 'POST',
        body: JSON.stringify({
          ...newSchool,
          approxStrength: Number(newSchool.approxStrength),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save school.');
      onNotify(`Created ${json.school.schoolCode} — ${json.school.name}.`);
      setShowAddModal(false);
      setNewSchool({
        name: '',
        address: '',
        state: '',
        district: '',
        cityVillage: '',
        schoolType: 'Government',
        contactPerson: '',
        contactPhone: '',
        contactEmail: '',
        gradesCovered: '5–9',
        approxStrength: '150',
        firstVisitDate: '',
        status: 'Onboarding',
        followUpNotes: '',
        notes: '',
      });
      fetchSchools();
    } catch (err) {
      setSchoolFormError(err instanceof Error ? err.message : 'Unable to save school.');
    } finally {
      setSavingSchool(false);
    }
  };

  // Log Visit Form State
  const [visitForm, setVisitForm] = useState({
    visitDate: new Date().toISOString().slice(0, 10),
    purpose: '',
    coordinatorName: '',
    studentsMet: '25',
    summary: '',
    followUpNeeded: false,
    followUpNotes: '',
    nextVisitDate: '',
  });
  const [savingVisit, setSavingVisit] = useState(false);

  const handleLogVisit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSchoolId) return;
    setSavingVisit(true);
    try {
      const res = await authFetch(`/api/schools/${selectedSchoolId}/visits`, {
        method: 'POST',
        body: JSON.stringify({
          ...visitForm,
          studentsMet: Number(visitForm.studentsMet),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Unable to log visit.');
      onNotify('School visit logged.');
      setShowVisitModal(false);
      setVisitForm({
        visitDate: new Date().toISOString().slice(0, 10),
        purpose: '',
        coordinatorName: '',
        studentsMet: '25',
        summary: '',
        followUpNeeded: false,
        followUpNotes: '',
        nextVisitDate: '',
      });
      loadSchoolDetail(selectedSchoolId);
      fetchSchools();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save visit.');
    } finally {
      setSavingVisit(false);
    }
  };

  // ==================== SCHOOL PROFILE VIEW ====================
  if (selectedSchoolId) {
    if (detailLoading || !detail) {
      return (
        <div className="space-y-6 animate-pulse">
          <div className="h-8 w-40 bg-white rounded" />
          <div className="h-44 bg-white border border-[#C8DFD2] rounded-xl" />
          <div className="h-72 bg-white border border-[#C8DFD2] rounded-xl" />
        </div>
      );
    }

    const s = detail.school;
    return (
      <div className="space-y-6">
        <button
          onClick={() => onSelectSchool(null)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B6E5C] hover:text-[#1E4634] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to School Directory</span>
        </button>

        {/* School Header Card */}
        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs text-[#4B6E5C]">
              <span className="font-mono">{s.schoolCode}</span> · {s.schoolType} · {s.status}
              {s.isSample ? ' · Sample Record' : ''}
            </p>
            <h1 className="font-serif text-3xl text-[#1E4634] leading-tight">{s.name}</h1>
            <p className="text-sm text-[#4B6E5C]">
              {s.address}, {s.cityVillage}, {s.district}, {s.state}
            </p>
            <p className="text-xs text-[#1E4634]/80 pt-1">
              Contact: {s.contactPerson}
              {s.contactPhone ? ` · ${s.contactPhone}` : ''}
              {s.contactEmail ? ` · ${s.contactEmail}` : ''}
            </p>
            {s.followUpNotes && (
              <p className="text-xs text-[#92400E] bg-[#FEF3C7]/60 px-3 py-2 rounded-lg mt-2">
                Follow-up note: {s.followUpNotes}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              onClick={() => openQrForSchool(s)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Registration Link & QR</span>
            </button>
            {canWrite && (
              <>
                <button
                  onClick={() => setShowVisitModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-[#1E4634] text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Log Visit</span>
                </button>
                <button
                  onClick={() => toggleFollowUp(s)}
                  className="px-4 py-2 bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-[#1E4634] text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {s.followUpRequired ? 'Clear Follow-up' : 'Flag Follow-up'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* School KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Registered students', value: s.studentCount },
            { label: 'Approx. school strength', value: s.approxStrength },
            { label: 'Grades covered', value: s.gradesCovered },
            { label: 'Visits logged', value: s.visitCount },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-[#C8DFD2] rounded-xl p-4">
              <div className="text-xs text-[#4B6E5C] mb-1">{k.label}</div>
              <div className="font-mono text-2xl font-medium text-[#1E4634] tabular-nums">
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {/* School Charts */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
            <h2 className="font-serif text-xl text-[#1E4634] mb-4">Students by grade</h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={detail.gradeDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(25,55,47,0.08)" vertical={false} />
                  <XAxis dataKey="grade" tick={{ fill: '#4B6E5C', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#4B6E5C', fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" fill="#3A7D5C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
            <h2 className="font-serif text-xl text-[#1E4634] mb-4">Interest distribution</h2>
            {detail.interestDistribution.length === 0 ? (
              <p className="text-sm text-[#4B6E5C] py-12 text-center">
                No interests recorded yet. Share the school QR code to begin onboarding students.
              </p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={detail.interestDistribution} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(25,55,47,0.08)" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fill: '#4B6E5C', fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={128} tick={{ fill: '#1E4634', fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Selections" fill="#6BAE8C" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Registered Students & Visit History */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#C8DFD2] rounded-xl p-6">
            <h2 className="font-serif text-xl text-[#1E4634] mb-4">
              Registered students ({detail.students.length})
            </h2>
            {detail.students.length === 0 ? (
              <p className="text-sm text-[#4B6E5C] py-6">
                No students registered at this school yet. Open the Registration Link & QR modal to register students automatically under {s.schoolCode}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                      <th className="py-2 pr-4 font-medium">Student</th>
                      <th className="py-2 pr-4 font-medium">Grade</th>
                      <th className="py-2 pr-4 font-medium">Primary Interest</th>
                      <th className="py-2 pr-4 font-medium">Stage</th>
                      <th className="py-2 font-medium">Consent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5F2EB] text-xs">
                    {detail.students.map((st) => (
                      <tr key={st.id} className="hover:bg-[#F1F8F4]">
                        <td className="py-2.5 pr-4">
                          <div className="font-medium text-[#1E4634]">{st.fullName}</div>
                          <div className="font-mono text-[11px] text-[#4B6E5C]">{st.studentCode}</div>
                        </td>
                        <td className="py-2.5 pr-4 tabular-nums">{st.grade}</td>
                        <td className="py-2.5 pr-4">{st.primaryInterestName}</td>
                        <td className="py-2.5 pr-4">{st.journeyStage}</td>
                        <td className="py-2.5">{st.consentStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white border border-[#C8DFD2] rounded-xl p-6">
            <h2 className="font-serif text-xl text-[#1E4634] mb-4">
              Visit history ({detail.visits.length})
            </h2>
            {detail.visits.length === 0 ? (
              <p className="text-sm text-[#4B6E5C] py-6">No school visits logged yet.</p>
            ) : (
              <div className="divide-y divide-[#E5F2EB]">
                {detail.visits.map((v) => (
                  <div key={v.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#1E4634]">{v.purpose}</span>
                      <span className="font-mono text-[11px] text-[#4B6E5C] tabular-nums">
                        {v.visitDate}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B6E5C] leading-relaxed">{v.summary}</p>
                    <p className="text-[11px] text-[#4B6E5C]">
                      {v.coordinatorName} · {v.studentsMet} students met
                      {v.followUpNeeded ? ' · Follow-up requested' : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Activities & Resources Shared */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
            <h2 className="font-serif text-xl text-[#1E4634] mb-3">Activities conducted</h2>
            {detail.activities.length === 0 ? (
              <p className="text-xs text-[#4B6E5C]">No school-specific activities linked yet.</p>
            ) : (
              <div className="divide-y divide-[#E5F2EB]">
                {detail.activities.map((a) => (
                  <div key={a.id} className="py-2.5 text-xs">
                    <div className="font-medium text-[#1E4634]">{a.title}</div>
                    <div className="text-[#4B6E5C]">
                      {a.interestName} · {a.gradeRange} · {a.status}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
            <h2 className="font-serif text-xl text-[#1E4634] mb-3">Resources shared</h2>
            {detail.resourcesShared.length === 0 ? (
              <p className="text-xs text-[#4B6E5C]">No resources assigned to this school yet.</p>
            ) : (
              <div className="divide-y divide-[#E5F2EB]">
                {detail.resourcesShared.map((r) => (
                  <div key={`${r.id}-${r.assignedAt}`} className="py-2.5 text-xs">
                    <div className="font-medium text-[#1E4634]">{r.title}</div>
                    <div className="text-[#4B6E5C]">
                      {r.resourceType} · {r.difficultyLevel} · {r.language}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Log Visit Modal */}
        {showVisitModal && (
          <div className="fixed inset-0 z-50 bg-[#3A7D5C]/45 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-serif text-2xl text-[#1E4634]">Log School Visit</h3>
                <button onClick={() => setShowVisitModal(false)} className="p-1 cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>
              <form onSubmit={handleLogVisit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Visit Date *</label>
                    <input
                      type="date"
                      required
                      value={visitForm.visitDate}
                      onChange={(e) => setVisitForm({ ...visitForm, visitDate: e.target.value })}
                      className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Students Met</label>
                    <input
                      type="number"
                      min={0}
                      value={visitForm.studentsMet}
                      onChange={(e) => setVisitForm({ ...visitForm, studentsMet: e.target.value })}
                      className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Purpose *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Discovery circle & drawing prompt"
                    value={visitForm.purpose}
                    onChange={(e) => setVisitForm({ ...visitForm, purpose: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Coordinator Name *</label>
                  <input
                    type="text"
                    required
                    value={visitForm.coordinatorName}
                    onChange={(e) => setVisitForm({ ...visitForm, coordinatorName: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Summary & Observations *</label>
                  <textarea
                    rows={3}
                    required
                    value={visitForm.summary}
                    onChange={(e) => setVisitForm({ ...visitForm, summary: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={visitForm.followUpNeeded}
                    onChange={(e) =>
                      setVisitForm({ ...visitForm, followUpNeeded: e.target.checked })
                    }
                    className="accent-[#1E4634]"
                  />
                  <span>Follow-up required after this visit</span>
                </label>
                {visitForm.followUpNeeded && (
                  <input
                    type="text"
                    placeholder="Follow-up note..."
                    value={visitForm.followUpNotes}
                    onChange={(e) => setVisitForm({ ...visitForm, followUpNotes: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                )}
                <button
                  type="submit"
                  disabled={savingVisit}
                  className="w-full py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  {savingVisit ? 'Saving...' : 'Save Visit Log'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* QR Code Modal (Shared below) */}
        {qrModal && (
          <QrDialog
            qrModal={qrModal}
            copied={copied}
            onClose={() => setQrModal(null)}
            onCopy={() => copyLink(qrModal.registrationUrl)}
            onDownload={downloadQrPng}
            onOpenForm={() => {
              const slug = qrModal.slug;
              setQrModal(null);
              onOpenPublicRegister(slug);
            }}
          />
        )}
      </div>
    );
  }

  // ==================== SCHOOL DIRECTORY VIEW ====================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Central School Directory · Phase 2 Core</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">Partner Schools</h1>
        </div>
        {canWrite && (
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add New School</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#C8DFD2] rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#4B6E5C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search name, ID, village..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm focus:outline-none focus:border-[#3A7D5C]"
          />
        </div>
        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setDistrictFilter('All');
          }}
          className="px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
        >
          {states.map((st) => (
            <option key={st} value={st}>
              {st === 'All' ? 'All States' : st}
            </option>
          ))}
        </select>
        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
        >
          {districts.map((d) => (
            <option key={d} value={d}>
              {d === 'All' ? 'All Districts' : d}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
        >
          <option value="All">All Statuses</option>
          {SCHOOL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#C8DFD2] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3 animate-pulse">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 bg-[#F1F8F4] rounded" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-[#991B1B]">{error}</div>
        ) : schools.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[#4B6E5C]">No schools match your current filters.</p>
            {canWrite && (
              <button
                onClick={() => setShowAddModal(true)}
                className="px-4 py-2 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                Add First School
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F1F8F4] border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                  <th className="py-3 px-5 font-medium">School</th>
                  <th className="py-3 px-4 font-medium">Location</th>
                  <th className="py-3 px-4 font-medium">Type & Grades</th>
                  <th className="py-3 px-4 font-medium text-right">Students</th>
                  <th className="py-3 px-4 font-medium text-right">Visits</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5F2EB] text-sm">
                {schools.map((school) => (
                  <tr key={school.id} className="hover:bg-[#F1F8F4]/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <button
                        onClick={() => onSelectSchool(school.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-medium text-[#1E4634] group-hover:underline">
                          {school.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#4B6E5C]">
                          {school.schoolCode}
                          {school.isSample ? ' · Sample' : ''}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#4B6E5C]">
                      <div className="text-[#1E4634]">{school.cityVillage}</div>
                      <div>
                        {school.district}, {school.state}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#4B6E5C]">
                      <div>{school.schoolType}</div>
                      <div>Grades {school.gradesCovered}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#1E4634]">
                      {school.studentCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#4B6E5C]">
                      {school.visitCount}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span
                        className={
                          school.status === 'Follow-up Required'
                            ? 'text-[#92400E] font-medium'
                            : school.status === 'Active'
                              ? 'text-[#1E4634] font-medium'
                              : 'text-[#4B6E5C]'
                        }
                      >
                        {school.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        onClick={() => openQrForSchool(school)}
                        title="Registration Link & QR Code"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#1E4634] border border-[#C8DFD2] hover:border-[#3A7D5C] rounded-md mr-2 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR</span>
                      </button>
                      <button
                        onClick={() => onSelectSchool(school.id)}
                        className="text-xs font-medium text-[#1E4634] underline underline-offset-4 cursor-pointer"
                      >
                        Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add New School Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#3A7D5C]/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-2xl w-full p-6 sm:p-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-serif text-2xl text-[#1E4634]">Add New School</h2>
                <p className="text-xs text-[#4B6E5C]">
                  A unique School ID and student registration link will be generated automatically.
                </p>
              </div>
              <button onClick={() => setShowAddModal(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5 text-[#4B6E5C]" />
              </button>
            </div>

            <form onSubmit={handleCreateSchool} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">School Name *</label>
                  <input
                    type="text"
                    required
                    value={newSchool.name}
                    onChange={(e) => setNewSchool({ ...newSchool, name: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">School Address *</label>
                  <input
                    type="text"
                    required
                    value={newSchool.address}
                    onChange={(e) => setNewSchool({ ...newSchool, address: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={newSchool.state}
                    onChange={(e) => setNewSchool({ ...newSchool, state: e.target.value })}
                    placeholder="e.g. Telangana"
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">District *</label>
                  <input
                    type="text"
                    required
                    value={newSchool.district}
                    onChange={(e) => setNewSchool({ ...newSchool, district: e.target.value })}
                    placeholder="e.g. Warangal"
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">City / Village *</label>
                  <input
                    type="text"
                    required
                    value={newSchool.cityVillage}
                    onChange={(e) => setNewSchool({ ...newSchool, cityVillage: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">School Type *</label>
                  <select
                    value={newSchool.schoolType}
                    onChange={(e) => setNewSchool({ ...newSchool, schoolType: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  >
                    <option value="Government">Government</option>
                    <option value="Government Aided">Government Aided</option>
                    <option value="Rural Private">Rural Private</option>
                    <option value="Community">Community</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={newSchool.contactPerson}
                    onChange={(e) => setNewSchool({ ...newSchool, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Authorised Phone</label>
                  <input
                    type="tel"
                    value={newSchool.contactPhone}
                    onChange={(e) => setNewSchool({ ...newSchool, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Grades Covered</label>
                  <input
                    type="text"
                    value={newSchool.gradesCovered}
                    onChange={(e) => setNewSchool({ ...newSchool, gradesCovered: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Approx. Strength *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newSchool.approxStrength}
                    onChange={(e) => setNewSchool({ ...newSchool, approxStrength: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">First Visit Date</label>
                  <input
                    type="date"
                    value={newSchool.firstVisitDate}
                    onChange={(e) => setNewSchool({ ...newSchool, firstVisitDate: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Current Status</label>
                  <select
                    value={newSchool.status}
                    onChange={(e) => setNewSchool({ ...newSchool, status: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  >
                    {SCHOOL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={newSchool.notes}
                  onChange={(e) => setNewSchool({ ...newSchool, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                />
              </div>

              {schoolFormError && (
                <p className="text-xs text-[#991B1B] bg-[#FEF2F2] px-3 py-2 rounded-lg">
                  {schoolFormError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#4B6E5C] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSchool}
                  className="px-5 py-2.5 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  {savingSchool ? 'Saving...' : 'Create School Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrModal && (
        <QrDialog
          qrModal={qrModal}
          copied={copied}
          onClose={() => setQrModal(null)}
          onCopy={() => copyLink(qrModal.registrationUrl)}
          onDownload={downloadQrPng}
          onOpenForm={() => {
            const slug = qrModal.slug;
            setQrModal(null);
            onOpenPublicRegister(slug);
          }}
        />
      )}
    </div>
  );
}

function QrDialog({
  qrModal,
  copied,
  onClose,
  onCopy,
  onDownload,
  onOpenForm,
}: {
  qrModal: {
    registrationUrl: string;
    schoolCode: string;
    schoolName: string;
    dataUrl: string;
    slug: string;
  };
  copied: boolean;
  onClose: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onOpenForm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-[#3A7D5C]/45 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-md w-full p-6 text-center space-y-4">
        <div className="flex items-start justify-between text-left">
          <div>
            <p className="font-mono text-[11px] text-[#4B6E5C]">{qrModal.schoolCode}</p>
            <h3 className="font-serif text-xl text-[#1E4634]">{qrModal.schoolName}</h3>
          </div>
          <button onClick={onClose} className="p-1 cursor-pointer">
            <X className="w-5 h-5 text-[#4B6E5C]" />
          </button>
        </div>

        <div className="inline-block p-3 bg-[#F1F8F4] border border-[#C8DFD2] rounded-xl">
          <img
            src={qrModal.dataUrl}
            alt={`Student registration QR code for ${qrModal.schoolName}`}
            className="w-56 h-56 mx-auto"
          />
        </div>

        <p className="text-xs text-[#4B6E5C]">
          Students scanning this QR code are automatically linked to{' '}
          <strong className="text-[#1E4634]">{qrModal.schoolName}</strong> with guardian consent confirmation.
        </p>

        <div className="flex items-center gap-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg p-2">
          <input
            type="text"
            readOnly
            value={qrModal.registrationUrl}
            className="flex-1 text-xs font-mono text-[#1E4634] bg-transparent outline-none truncate"
          />
          <button
            onClick={onCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#3A7D5C] text-white text-xs rounded-md shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={onDownload}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 border border-[#C8DFD2] text-xs font-medium text-[#1E4634] rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>
          <button
            onClick={onOpenForm}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Form</span>
          </button>
        </div>
      </div>
    </div>
  );
}
