import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  InterestDTO,
  ProfileDTO,
  SchoolDTO,
  StudentSummaryDTO,
} from '../types.ts';
import { ROLE_LABELS } from '../types.ts';
import { SchoolAdminsPanel } from './SchoolAdminsPanel.tsx';

interface ModuleProps {
  section: string;
  profile: ProfileDTO;
  onNotify: (msg: string) => void;
  onExportCsv: (type: 'schools' | 'students') => void;
}

interface StudentDetailResponse {
  student: StudentSummaryDTO;
  interests: { id: number; name: string; isPrimary: boolean; discoveryReason: string | null }[];
  journeys: {
    id: number;
    title: string;
    currentStage: string;
    status: string;
    nextRecommendedAction: string | null;
    interestName: string;
    milestones: { id: number; stage: string; title: string; status: string }[];
  }[];
  observations: { id: number; observationType: string; note: string; observedByName: string; recordedAt: string }[];
  assignedResources: { id: number; title: string; resourceType: string; difficultyLevel: string; status: string }[];
  assignedActivities: { id: number; title: string; status: string; deadline: string | null }[];
  consents: { id: number; guardianName: string; status: string; method: string; recordedAt: string }[];
}

export function ConnectedModules({ section, profile, onNotify, onExportCsv }: ModuleProps) {
  const isMainAdmin = Boolean(profile.isMainAdmin);
  const isFounder = profile.role === 'super_admin';
  const canCreateStudent = ['super_admin', 'school_coordinator', 'student_guide'].includes(
    profile.role
  );

  // ---------------- STUDENTS ----------------
  const [students, setStudents] = useState<StudentSummaryDTO[]>([]);
  const [schools, setSchools] = useState<SchoolDTO[]>([]);
  const [interests, setInterests] = useState<InterestDTO[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentSchoolFilter, setStudentSchoolFilter] = useState('All');
  const [studentGradeFilter, setStudentGradeFilter] = useState('All');
  const [studentDetail, setStudentDetail] = useState<StudentDetailResponse | null>(null);
  const [showAddStudent, setShowAddStudent] = useState(false);

  const [newStudent, setNewStudent] = useState({
    schoolId: '',
    fullName: '',
    grade: '6',
    age: '',
    primaryInterestId: '',
    enjoymentNote: '',
    exploreNote: '',
    aspirations: '',
    guardianName: '',
    guardianPhone: '',
    consentGranted: true,
  });

  // ---------------- INTERESTS ----------------
  const [showAddInterest, setShowAddInterest] = useState(false);
  const [newInterest, setNewInterest] = useState({
    name: '',
    domainGroup: 'Creative',
    description: '',
  });

  // ---------------- TEAM (2 Permanent Main Admins -> 5 Admins) ----------------
  const [mainAdminsList, setMainAdminsList] = useState<
    {
      id: number;
      slotNumber: number;
      fullName: string;
      email: string | null;
      isLocked: boolean;
      accessId: string | null;
    }[]
  >([]);
  const [editingMainSlot, setEditingMainSlot] = useState<{
    slotNumber: number;
    fullName: string;
    email: string;
    lockPermanently: boolean;
  } | null>(null);
  const [showAddMember, setShowAddMember] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<{
    id: number;
    fullName: string;
    email: string;
    assignedRegion: string;
  } | null>(null);
  const [newMember, setNewMember] = useState({
    fullName: '',
    email: '',
    role: 'super_admin',
    assignedRegion: '',
  });

  // ---------------- MODULES DATA ----------------
  const [modulesData, setModulesData] = useState<{
    journeys: any[];
    resources: any[];
    activities: any[];
    opportunities: any[];
    team: any[];
    notifications: any[];
    inquiries: any[];
    submissions: any[];
    auditLogs: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      if (section === 'students') {
        const params = new URLSearchParams();
        if (studentSearch.trim()) params.set('search', studentSearch.trim());
        if (studentSchoolFilter !== 'All') params.set('schoolId', studentSchoolFilter);
        if (studentGradeFilter !== 'All') params.set('grade', studentGradeFilter);
        const [stRes, scRes, inRes] = await Promise.all([
          authFetch(`/api/students?${params.toString()}`),
          authFetch('/api/schools'),
          authFetch('/api/interests'),
        ]);
        const stJson = await stRes.json();
        const scJson = await scRes.json();
        const inJson = await inRes.json();
        setStudents(stJson.students || []);
        setSchools(scJson.schools || []);
        setInterests(inJson.interests || []);
        if (!newStudent.schoolId && scJson.schools?.[0]?.id) {
          setNewStudent((p) => ({ ...p, schoolId: String(scJson.schools[0].id) }));
        }
        if (!newStudent.primaryInterestId && inJson.interests?.[0]?.id) {
          setNewStudent((p) => ({ ...p, primaryInterestId: String(inJson.interests[0].id) }));
        }
      } else if (section === 'interests') {
        const res = await authFetch('/api/interests');
        const json = await res.json();
        setInterests(json.interests || []);
      } else {
        const [modRes, stRes, scRes, mainRes] = await Promise.all([
          authFetch('/api/modules/overview'),
          section === 'reports' ? authFetch('/api/students') : Promise.resolve(null),
          section === 'reports' ? authFetch('/api/schools') : Promise.resolve(null),
          section === 'team' ? authFetch('/api/main-admins') : Promise.resolve(null),
        ]);
        const modJson = await modRes.json();
        setModulesData(modJson);
        if (stRes) setStudents((await stRes.json()).students || []);
        if (scRes) setSchools((await scRes.json()).schools || []);
        if (mainRes) {
          const mj = await mainRes.json().catch(() => ({}));
          setMainAdminsList(mj.mainAdmins || []);
        }
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load section data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [section, studentSearch, studentSchoolFilter, studentGradeFilter]);

  const openStudentProfile = async (id: number) => {
    try {
      const res = await authFetch(`/api/students/${id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load student profile.');
      setStudentDetail(json);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to open profile.');
    }
  };

  const handleCreateStudent = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/students', {
        method: 'POST',
        body: JSON.stringify({
          ...newStudent,
          schoolId: Number(newStudent.schoolId),
          grade: Number(newStudent.grade),
          age: newStudent.age ? Number(newStudent.age) : null,
          primaryInterestId: Number(newStudent.primaryInterestId),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not register student.');
      onNotify(`Registered ${json.student.studentCode}.`);
      setShowAddStudent(false);
      setNewStudent((p) => ({ ...p, fullName: '', enjoymentNote: '', exploreNote: '', aspirations: '' }));
      loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleCreateInterest = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/interests', {
        method: 'POST',
        body: JSON.stringify(newInterest),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add category.');
      onNotify(`Added interest category "${json.interest.name}".`);
      setShowAddInterest(false);
      setNewInterest({ name: '', domainGroup: 'Creative', description: '' });
      loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save category.');
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/team', {
        method: 'POST',
        body: JSON.stringify({ ...newMember, role: 'super_admin' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not add Main Admin.');
      onNotify(`Added Main Admin ${json.member.fullName}.`);
      setShowAddMember(false);
      setNewMember({ fullName: '', email: '', role: 'super_admin', assignedRegion: '' });
      loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add Main Admin.');
    }
  };

  const handleUpdateAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    try {
      const res = await authFetch(`/api/team/${editingAdmin.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editingAdmin.fullName,
          email: editingAdmin.email,
          assignedRegion: editingAdmin.assignedRegion,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update Main Admin slot.');
      onNotify(`Updated Main Admin slot to ${json.member.fullName}.`);
      setEditingAdmin(null);
      loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update slot.');
    }
  };

  const handleSaveMainAdminSlot = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMainSlot) return;
    try {
      const res = await authFetch(`/api/main-admins/${editingMainSlot.slotNumber}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editingMainSlot.fullName,
          email: editingMainSlot.email,
          lockPermanently: editingMainSlot.lockPermanently,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save Main Admin slot.');
      onNotify(
        editingMainSlot.lockPermanently
          ? `Main Admin ${editingMainSlot.slotNumber} saved permanently!`
          : `Main Admin ${editingMainSlot.slotNumber} updated.`
      );
      setEditingMainSlot(null);
      loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save Main Admin.');
    }
  };

  const markNotificationRead = async (id: number) => {
    try {
      await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      loadData();
    } catch {
      onNotify('Could not update notification.');
    }
  };

  if (loading && section !== 'settings') {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 w-64 bg-white rounded" />
        <div className="h-72 bg-white border border-[#C8DFD2] rounded-xl" />
      </div>
    );
  }

  // ==================== STUDENTS DIRECTORY ====================
  if (section === 'students') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#4B6E5C] mb-1">Student Discovery Directory · Live database</p>
            <h1 className="font-serif text-3xl text-[#1E4634]">Students</h1>
          </div>
          {canCreateStudent && (
            <button
              onClick={() => setShowAddStudent(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer self-start"
            >
              <Plus className="w-4 h-4" />
              <span>Register Student</span>
            </button>
          )}
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl p-4 grid sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#4B6E5C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name or Student ID..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
            />
          </div>
          <select
            value={studentSchoolFilter}
            onChange={(e) => setStudentSchoolFilter(e.target.value)}
            className="px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
          >
            <option value="All">All Schools</option>
            {schools.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={studentGradeFilter}
            onChange={(e) => setStudentGradeFilter(e.target.value)}
            className="px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
          >
            <option value="All">All Grades (5–9)</option>
            {[5, 6, 7, 8, 9].map((g) => (
              <option key={g} value={String(g)}>
                Grade {g}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F1F8F4] border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                  <th className="py-3 px-5 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">School</th>
                  <th className="py-3 px-4 font-medium">Grade</th>
                  <th className="py-3 px-4 font-medium">Primary & Additional Interests</th>
                  <th className="py-3 px-4 font-medium">Journey Stage</th>
                  <th className="py-3 px-5 font-medium">Consent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5F2EB] text-xs">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-[#F1F8F4]/70">
                    <td className="py-3 px-5">
                      <button
                        onClick={() => openStudentProfile(st.id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="text-sm font-medium text-[#1E4634] group-hover:underline">
                          {st.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-[#4B6E5C]">{st.studentCode}</div>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-[#4B6E5C]">{st.schoolName}</td>
                    <td className="py-3 px-4 tabular-nums">{st.grade}</td>
                    <td className="py-3 px-4">
                      <div className="text-[#1E4634] font-medium">{st.primaryInterestName}</div>
                      {st.additionalInterests.length > 0 && (
                        <div className="text-[#4B6E5C]">{st.additionalInterests.join(' · ')}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">{st.journeyStage}</td>
                    <td className="py-3 px-5">
                      <span
                        className={
                          st.consentStatus === 'Granted' ? 'text-[#1E4634]' : 'text-[#92400E] font-medium'
                        }
                      >
                        {st.consentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Student Profile Drawer Modal */}
        {studentDetail && (
          <div className="fixed inset-0 z-50 bg-[#3A7D5C]/45 flex justify-end">
            <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 sm:p-8 space-y-6">
              <div className="flex items-start justify-between border-b border-[#C8DFD2] pb-4">
                <div>
                  <p className="font-mono text-xs text-[#4B6E5C]">
                    {studentDetail.student.studentCode} · {studentDetail.student.schoolCode}
                  </p>
                  <h2 className="font-serif text-2xl text-[#1E4634] mt-1">
                    {studentDetail.student.fullName}
                  </h2>
                  <p className="text-xs text-[#4B6E5C]">
                    {studentDetail.student.schoolName} · Grade {studentDetail.student.grade} · Consent:{' '}
                    {studentDetail.student.consentStatus}
                  </p>
                </div>
                <button onClick={() => setStudentDetail(null)} className="p-1 cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <h3 className="font-serif text-lg text-[#1E4634]">Interest Discovery</h3>
                <p className="text-xs text-[#4B6E5C]">
                  {studentDetail.interests
                    .map((i) => (i.isPrimary ? `${i.name} (Primary)` : i.name))
                    .join(' · ')}
                </p>
                {studentDetail.student.enjoymentNote && (
                  <div>
                    <div className="text-[11px] text-[#4B6E5C]">Enjoys doing</div>
                    <p className="text-xs text-[#1E4634]">{studentDetail.student.enjoymentNote}</p>
                  </div>
                )}
                {studentDetail.student.exploreNote && (
                  <div>
                    <div className="text-[11px] text-[#4B6E5C]">Wants to explore</div>
                    <p className="text-xs text-[#1E4634]">{studentDetail.student.exploreNote}</p>
                  </div>
                )}
                {studentDetail.student.aspirations && (
                  <div>
                    <div className="text-[11px] text-[#4B6E5C]">Aspirations</div>
                    <p className="text-xs text-[#1E4634]">{studentDetail.student.aspirations}</p>
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-4 border-t border-[#C8DFD2]">
                <h3 className="font-serif text-lg text-[#1E4634]">Learning Journey</h3>
                {studentDetail.journeys.map((j) => (
                  <div key={j.id} className="bg-[#F1F8F4] border border-[#C8DFD2] rounded-xl p-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#1E4634]">{j.title}</span>
                      <span className="text-[#4B6E5C]">{j.currentStage}</span>
                    </div>
                    {j.nextRecommendedAction && (
                      <p className="text-xs text-[#4B6E5C]">Next: {j.nextRecommendedAction}</p>
                    )}
                    <div className="pt-2 border-t border-[#C8DFD2] space-y-1">
                      {j.milestones.map((m) => (
                        <div key={m.id} className="text-xs flex justify-between">
                          <span className="text-[#1E4634]">{m.title}</span>
                          <span className="text-[#4B6E5C]">{m.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-4 border-t border-[#C8DFD2]">
                <h3 className="font-serif text-lg text-[#1E4634]">Coordinator Observations</h3>
                {studentDetail.observations.length === 0 ? (
                  <p className="text-xs text-[#4B6E5C]">No observations recorded yet.</p>
                ) : (
                  studentDetail.observations.map((o) => (
                    <div key={o.id} className="text-xs py-2 border-b border-[#C8DFD2]">
                      <p className="text-[#1E4634]">{o.note}</p>
                      <p className="text-[#4B6E5C] mt-0.5">
                        {o.observedByName} · {new Date(o.recordedAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Register Student Modal */}
        {showAddStudent && (
          <div className="fixed inset-0 z-50 bg-[#3A7D5C]/45 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif text-2xl text-[#1E4634]">Register Student</h2>
                <button onClick={() => setShowAddStudent(false)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>
              <form onSubmit={handleCreateStudent} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Student Name *</label>
                  <input
                    required
                    value={newStudent.fullName}
                    onChange={(e) => setNewStudent({ ...newStudent, fullName: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">School *</label>
                    <select
                      value={newStudent.schoolId}
                      onChange={(e) => setNewStudent({ ...newStudent, schoolId: e.target.value })}
                      className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                    >
                      {schools.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Grade *</label>
                    <select
                      value={newStudent.grade}
                      onChange={(e) => setNewStudent({ ...newStudent, grade: e.target.value })}
                      className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                    >
                      {[5, 6, 7, 8, 9].map((g) => (
                        <option key={g} value={String(g)}>
                          Grade {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Primary Interest *</label>
                  <select
                    value={newStudent.primaryInterestId}
                    onChange={(e) =>
                      setNewStudent({ ...newStudent, primaryInterestId: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                  >
                    {interests.map((i) => (
                      <option key={i.id} value={String(i.id)}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  placeholder="What they enjoy doing..."
                  value={newStudent.enjoymentNote}
                  onChange={(e) => setNewStudent({ ...newStudent, enjoymentNote: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <input
                  placeholder="Aspirations (optional)"
                  value={newStudent.aspirations}
                  onChange={(e) => setNewStudent({ ...newStudent, aspirations: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={newStudent.consentGranted}
                    onChange={(e) =>
                      setNewStudent({ ...newStudent, consentGranted: e.target.checked })
                    }
                    className="accent-[#1E4634]"
                  />
                  <span>Guardian consent verified</span>
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Save Student Profile
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== INTERESTS ====================
  if (section === 'interests') {
    return (
      <div className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#4B6E5C] mb-1">Interest Discovery Categories</p>
            <h1 className="font-serif text-3xl text-[#1E4634]">Interests ({interests.length})</h1>
          </div>
          {isFounder && (
            <button
              onClick={() => setShowAddInterest(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Category</span>
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {interests.map((item) => (
            <div key={item.id} className="bg-white border border-[#C8DFD2] rounded-xl p-5 space-y-1.5">
              <div className="flex justify-between text-xs text-[#4B6E5C]">
                <span>{item.domainGroup}</span>
                <span className="font-mono tabular-nums">{item.studentCount ?? 0} selections</span>
              </div>
              <h2 className="font-serif text-lg text-[#1E4634]">{item.name}</h2>
              <p className="text-xs text-[#4B6E5C] leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        {showAddInterest && (
          <div className="fixed inset-0 z-50 bg-[#3A7D5C]/45 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="font-serif text-xl">New Interest Category</h2>
                <button onClick={() => setShowAddInterest(false)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>
              <form onSubmit={handleCreateInterest} className="space-y-3">
                <input
                  required
                  placeholder="Category Name"
                  value={newInterest.name}
                  onChange={(e) => setNewInterest({ ...newInterest, name: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <select
                  value={newInterest.domainGroup}
                  onChange={(e) => setNewInterest({ ...newInterest, domainGroup: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                >
                  <option>Creative</option>
                  <option>Expression</option>
                  <option>Making & Design</option>
                  <option>Nature & Movement</option>
                  <option>Community</option>
                  <option>Open Discovery</option>
                </select>
                <textarea
                  required
                  rows={3}
                  placeholder="Short description..."
                  value={newInterest.description}
                  onChange={(e) => setNewInterest({ ...newInterest, description: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Save Category
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== LEARNING JOURNEYS ====================
  if (section === 'journeys' && modulesData) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Individual Pathways · Phase 4 schema ready</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">Learning Journeys</h1>
        </div>
        <div className="bg-white border border-[#C8DFD2] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F1F8F4] border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                <th className="py-3 px-5 font-medium">Student</th>
                <th className="py-3 px-4 font-medium">Pathway</th>
                <th className="py-3 px-4 font-medium">Stage</th>
                <th className="py-3 px-4 font-medium">Next Recommended Action</th>
                <th className="py-3 px-5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5F2EB] text-xs">
              {modulesData.journeys.map((j) => (
                <tr key={j.id} className="hover:bg-[#F1F8F4]/60">
                  <td className="py-3 px-5">
                    <div className="font-medium text-[#1E4634]">{j.studentName}</div>
                    <div className="font-mono text-[11px] text-[#4B6E5C]">{j.studentCode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-[#1E4634]">{j.title}</div>
                    <div className="text-[#4B6E5C]">{j.schoolName}</div>
                  </td>
                  <td className="py-3 px-4 font-medium text-[#1E4634]">{j.currentStage}</td>
                  <td className="py-3 px-4 text-[#4B6E5C] max-w-xs">{j.nextRecommendedAction}</td>
                  <td className="py-3 px-5">{j.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ==================== RESOURCES ====================
  if (section === 'resources' && modulesData) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Reusable Library · Create once, assign widely</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">Resources Library</h1>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {modulesData.resources.map((r) => (
            <div key={r.id} className="bg-white border border-[#C8DFD2] rounded-xl p-6 space-y-2">
              <p className="text-xs text-[#4B6E5C]">
                {r.resourceType} · {r.difficultyLevel} · {r.language}
              </p>
              <h2 className="font-serif text-xl text-[#1E4634]">{r.title}</h2>
              <p className="text-xs text-[#4B6E5C] leading-relaxed">{r.description}</p>
              <p className="text-[11px] text-[#1E4634] pt-2 border-t border-[#C8DFD2]">
                {r.interestName} · {r.gradeRange}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== ACTIVITIES ====================
  if (section === 'activities' && modulesData) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Guided Exploration Tasks</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">Activities</h1>
        </div>
        <div className="bg-white border border-[#C8DFD2] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F1F8F4] border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                <th className="py-3 px-5 font-medium">Activity</th>
                <th className="py-3 px-4 font-medium">Interest</th>
                <th className="py-3 px-4 font-medium">School</th>
                <th className="py-3 px-4 font-medium">Deadline</th>
                <th className="py-3 px-5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5F2EB] text-xs">
              {modulesData.activities.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-5">
                    <div className="font-medium text-[#1E4634] text-sm">{a.title}</div>
                    <div className="text-[#4B6E5C]">{a.description}</div>
                  </td>
                  <td className="py-3 px-4">{a.interestName}</td>
                  <td className="py-3 px-4 text-[#4B6E5C]">{a.schoolName}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{a.deadline || '—'}</td>
                  <td className="py-3 px-5">{a.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ==================== OPPORTUNITIES ====================
  if (section === 'opportunities' && modulesData) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Verified Exposure Programmes</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">Opportunities</h1>
        </div>
        <div className="grid md:grid-cols-2 gap-5">
          {modulesData.opportunities.map((o) => (
            <div key={o.id} className="bg-white border border-[#C8DFD2] rounded-xl p-6 space-y-2">
              <p className="text-xs text-[#4B6E5C]">
                {o.category} · {o.interestName} {o.isVerified ? '· Verified' : ''}
              </p>
              <h2 className="font-serif text-xl text-[#1E4634]">{o.name}</h2>
              <p className="text-xs text-[#4B6E5C] leading-relaxed">{o.description}</p>
              <p className="text-xs text-[#1E4634] pt-2 border-t border-[#C8DFD2]">
                {o.location} {o.deadline ? `· Deadline ${o.deadline}` : ''}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== TEAM MANAGEMENT (2 MAIN ADMINS -> 5 ADMINS) ====================
  if (section === 'team' && modulesData) {
    const activeAdmins = modulesData.team.filter((t) => t.role === 'super_admin' && t.status === 'Active');
    const slotsFull = activeAdmins.length >= 5;
    return (
      <div className="space-y-8">
        {/* 2 Permanent Main Admins Panel */}
        <div className="space-y-4">
          <div>
            <p className="text-xs text-[#3A7D5C] font-medium mb-1">
              Permanent Owner Controls · Only these 2 can manage the 5 Admins
            </p>
            <h1 className="font-serif text-3xl text-[#1E4634]">2 Main Admins</h1>
            <p className="text-xs text-[#4B6E5C] mt-1">
              Each Main Admin receives one permanent unique Access ID. Enter and save both emails permanently below.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {mainAdminsList.map((ma) => (
              <div
                key={ma.slotNumber}
                className="bg-white border border-[#C8DFD2] rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#3A7D5C]">
                    Main Admin {ma.slotNumber} of 2
                  </span>
                  {ma.isLocked ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E4634] bg-[#E5F2EB] px-2.5 py-0.5 rounded-full">
                      <Lock className="w-3 h-3" /> Permanently Saved
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#4B6E5C]">Ready to save permanently</span>
                  )}
                </div>
                <div>
                  <div className="font-serif text-lg text-[#1E4634]">{ma.fullName}</div>
                  <div className="text-xs text-[#4B6E5C]">
                    {ma.email || 'Email not set yet'}
                  </div>
                </div>
                {isMainAdmin && ma.accessId && (
                  <div className="bg-[#F1F8F4] border border-[#C8DFD2] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#4B6E5C]">Permanent Login ID</span>
                    <span className="font-mono text-xs font-semibold text-[#1E4634] select-all">
                      {ma.accessId}
                    </span>
                  </div>
                )}
                {isMainAdmin && !ma.isLocked && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingMainSlot({
                        slotNumber: ma.slotNumber,
                        fullName: ma.fullName,
                        email: ma.email || '',
                        lockPermanently: true,
                      })
                    }
                    className="text-xs font-medium text-[#3A7D5C] underline underline-offset-4 cursor-pointer"
                  >
                    Enter Email & Save Permanently
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 5 Admins Directory */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs text-[#4B6E5C] mb-1">
                Strictly limited to 5 Admins · {activeAdmins.length} / 5 slots filled
              </p>
              <h2 className="font-serif text-2xl text-[#1E4634]">5 Admins Directory</h2>
              <p className="text-xs text-[#4B6E5C] mt-1">
                Only the 2 Main Admins above can add or edit these 5 Admin slots. Students see their contact details under Contact 5 Admins.
              </p>
            </div>
            {isMainAdmin && !slotsFull && (
              <button
                onClick={() => setShowAddMember(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Fill Admin Slot</span>
              </button>
            )}
          </div>
          <div className="bg-white border border-[#C8DFD2] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F1F8F4] border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                    <th className="py-3 px-5 font-medium">Slot</th>
                    <th className="py-3 px-4 font-medium">Name & Email</th>
                    {isMainAdmin && <th className="py-3 px-4 font-medium">Admin Login ID</th>}
                    <th className="py-3 px-4 font-medium">Region / Focus</th>
                    <th className="py-3 px-5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5F2EB] text-xs">
                  {modulesData.team.map((t, idx) => (
                    <tr key={t.id} className="hover:bg-[#F6FAF7]">
                      <td className="py-3.5 px-5 font-mono text-[#3A7D5C] font-medium">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#1E4634]">{t.fullName}</div>
                        <div className="text-[#4B6E5C]">{t.email}</div>
                      </td>
                      {isMainAdmin && (
                        <td className="py-3.5 px-4 font-mono text-[11px] text-[#1E4634] select-all">
                          {t.accessCode || '—'}
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-[#4B6E5C]">{t.assignedRegion || '—'}</td>
                      <td className="py-3.5 px-5 text-right">
                        {isMainAdmin ? (
                          <button
                            onClick={() =>
                              setEditingAdmin({
                                id: t.id,
                                fullName: t.fullName,
                                email: t.email,
                                assignedRegion: t.assignedRegion || '',
                              })
                            }
                            className="text-xs font-medium text-[#3A7D5C] underline underline-offset-4 cursor-pointer"
                          >
                            Edit
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#4B6E5C]">View only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* School Admins (2–3 per visited school) */}
        <SchoolAdminsPanel isMainAdmin={isMainAdmin} onNotify={onNotify} />

        {/* Save Main Admin Slot Modal */}
        {editingMainSlot && (
          <div className="fixed inset-0 z-50 bg-[#1E4634]/35 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="font-serif text-xl text-[#1E4634]">
                  Main Admin {editingMainSlot.slotNumber} of 2
                </h2>
                <button onClick={() => setEditingMainSlot(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>
              <form onSubmit={handleSaveMainAdminSlot} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name *</label>
                  <input
                    required
                    value={editingMainSlot.fullName}
                    onChange={(e) =>
                      setEditingMainSlot({ ...editingMainSlot, fullName: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email Address *</label>
                  <input
                    required
                    type="email"
                    value={editingMainSlot.email}
                    onChange={(e) =>
                      setEditingMainSlot({ ...editingMainSlot, email: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <label className="flex items-start gap-2.5 p-3 bg-[#F1F8F4] border border-[#C8DFD2] rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingMainSlot.lockPermanently}
                    onChange={(e) =>
                      setEditingMainSlot({
                        ...editingMainSlot,
                        lockPermanently: e.target.checked,
                      })
                    }
                    className="mt-0.5 w-4 h-4 accent-[#3A7D5C]"
                  />
                  <span className="text-xs text-[#1E4634] leading-relaxed">
                    Save and lock this Main Admin email permanently.
                  </span>
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Save Main Admin
                </button>
              </form>
            </div>
          </div>
        )}

        {editingAdmin && (
          <div className="fixed inset-0 z-50 bg-[#1E4634]/35 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="font-serif text-xl text-[#1E4634]">Update Main Admin Slot</h2>
                <button onClick={() => setEditingAdmin(null)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>
              <form onSubmit={handleUpdateAdmin} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name *</label>
                  <input
                    required
                    value={editingAdmin.fullName}
                    onChange={(e) => setEditingAdmin({ ...editingAdmin, fullName: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Google Sign-In Email *</label>
                  <input
                    required
                    type="email"
                    value={editingAdmin.email}
                    onChange={(e) => setEditingAdmin({ ...editingAdmin, email: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Region / Responsibility</label>
                  <input
                    value={editingAdmin.assignedRegion}
                    onChange={(e) =>
                      setEditingAdmin({ ...editingAdmin, assignedRegion: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Save Main Admin Details
                </button>
              </form>
            </div>
          </div>
        )}

        {showAddMember && (
          <div className="fixed inset-0 z-50 bg-[#1E4634]/35 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-[#C8DFD2] max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="font-serif text-xl text-[#1E4634]">Fill Main Admin Slot</h2>
                <button onClick={() => setShowAddMember(false)} className="cursor-pointer">
                  <X className="w-5 h-5 text-[#4B6E5C]" />
                </button>
              </div>
              <form onSubmit={handleAddMember} className="space-y-3">
                <input
                  required
                  placeholder="Full Name"
                  value={newMember.fullName}
                  onChange={(e) => setNewMember({ ...newMember, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Google Sign-In Email"
                  value={newMember.email}
                  onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <input
                  placeholder="Region / Focus (optional)"
                  value={newMember.assignedRegion}
                  onChange={(e) => setNewMember({ ...newMember, assignedRegion: e.target.value })}
                  className="w-full px-3 py-2 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#3A7D5C] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Add Main Admin
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== REPORTS ====================
  if (section === 'reports' && modulesData) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#4B6E5C] mb-1">Database-driven · No student ranking</p>
            <h1 className="font-serif text-3xl text-[#1E4634]">Reports & Analytics</h1>
          </div>
          <div className="flex gap-2.5">
            <button
              onClick={() => onExportCsv('schools')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Schools CSV</span>
            </button>
            <button
              onClick={() => onExportCsv('students')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#C8DFD2] text-[#1E4634] text-xs font-medium rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Students CSV</span>
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#C8DFD2] rounded-xl p-5">
            <div className="text-xs text-[#4B6E5C]">Schools tracked</div>
            <div className="font-mono text-3xl text-[#1E4634] mt-1 tabular-nums">{schools.length}</div>
          </div>
          <div className="bg-white border border-[#C8DFD2] rounded-xl p-5">
            <div className="text-xs text-[#4B6E5C]">Students registered</div>
            <div className="font-mono text-3xl text-[#1E4634] mt-1 tabular-nums">{students.length}</div>
          </div>
          <div className="bg-white border border-[#C8DFD2] rounded-xl p-5">
            <div className="text-xs text-[#4B6E5C]">Public inquiries received</div>
            <div className="font-mono text-3xl text-[#1E4634] mt-1 tabular-nums">
              {modulesData.inquiries.length}
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
          <h2 className="font-serif text-xl text-[#1E4634] mb-4">Audit & Governance Log</h2>
          <div className="divide-y divide-[#E5F2EB]">
            {modulesData.auditLogs.slice(0, 12).map((log) => (
              <div key={log.id} className="py-2.5 flex justify-between gap-4 text-xs">
                <div>
                  <span className="font-medium text-[#1E4634]">{log.summary}</span>
                  <span className="text-[#4B6E5C]"> · {log.actorEmail}</span>
                </div>
                <span className="font-mono text-[#4B6E5C] shrink-0">
                  {new Date(log.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== NOTIFICATIONS ====================
  if (section === 'notifications' && modulesData) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Alerts & Public Website Inquiries</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">Notifications</h1>
        </div>
        <div className="bg-white border border-[#C8DFD2] rounded-xl divide-y divide-[#E5F2EB]">
          {modulesData.notifications.map((n) => (
            <div key={n.id} className="p-5 flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-[#1E4634]">{n.title}</div>
                <p className="text-xs text-[#4B6E5C] mt-0.5">{n.message}</p>
                <p className="text-[11px] text-[#4B6E5C] mt-1">
                  {n.category} · {new Date(n.createdAt).toLocaleDateString()}
                </p>
              </div>
              {!n.isRead ? (
                <button
                  onClick={() => markNotificationRead(n.id)}
                  className="text-xs text-[#1E4634] underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mark read
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#4B6E5C] shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Read
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6 space-y-3">
          <h2 className="font-serif text-xl text-[#1E4634]">Public Inquiries</h2>
          {modulesData.inquiries.map((q) => (
            <div key={q.id} className="py-3 border-t border-[#C8DFD2] text-xs space-y-1">
              <div className="font-medium text-[#1E4634]">
                {q.inquiryType} · {q.fullName} ({q.email})
              </div>
              <p className="text-[#4B6E5C]">{q.message}</p>
              {q.stateDistrict && <p className="text-[11px] text-[#4B6E5C]">{q.stateDistrict}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ==================== SETTINGS ====================
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs text-[#4B6E5C] mb-1">Account & Child-Data Protection</p>
        <h1 className="font-serif text-3xl text-[#1E4634]">Settings</h1>
      </div>

      <div className="bg-white border border-[#C8DFD2] rounded-xl p-6 space-y-3">
        <h2 className="font-serif text-xl text-[#1E4634]">Signed-In Account</h2>
        <div className="text-sm space-y-1">
          <p>
            <span className="text-[#4B6E5C]">Name:</span> {profile.fullName}
          </p>
          <p>
            <span className="text-[#4B6E5C]">Email:</span> {profile.email}
          </p>
          <p>
            <span className="text-[#4B6E5C]">Role:</span>{' '}
            {ROLE_LABELS[profile.role] || profile.role}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#C8DFD2] rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#1E4634]">
          <ShieldCheck className="w-5 h-5" />
          <h2 className="font-serif text-xl">DPDP Act & Child Privacy Commitments</h2>
        </div>
        <ul className="text-xs text-[#4B6E5C] space-y-2 leading-relaxed list-disc pl-5">
          <li>Student profiles require authenticated role-based access and are never publicly exposed.</li>
          <li>QR registration captures explicit guardian consent confirmation and minimizes stored fields.</li>
          <li>Reports never rank children against one another.</li>
          <li>Export actions and record mutations are written to the server audit log.</li>
        </ul>
      </div>
    </div>
  );
}
