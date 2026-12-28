import { useEffect, useState, type FormEvent } from 'react';
import { Plus, School, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';

interface SchoolOption {
  id: number;
  schoolCode: string;
  name: string;
  cityVillage: string;
}

interface SchoolAdminRow {
  id: number;
  fullName: string;
  email: string;
  accessCode: string | null;
  status: string;
  schoolId: number;
  schoolCode: string;
  schoolName: string;
  cityVillage?: string;
}

interface SchoolAdminsPanelProps {
  isMainAdmin: boolean;
  onNotify: (msg: string) => void;
}

export function SchoolAdminsPanel({ isMainAdmin, onNotify }: SchoolAdminsPanelProps) {
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [admins, setAdmins] = useState<SchoolAdminRow[]>([]);
  const [maxPerSchool, setMaxPerSchool] = useState(3);
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [schRes, admRes] = await Promise.all([
        authFetch('/api/schools'),
        authFetch('/api/school-admins'),
      ]);
      if (schRes.ok) {
        const sj = await schRes.json();
        const list: SchoolOption[] = sj.schools || [];
        setSchools(list);
        setSelectedSchoolId((prev) => prev || (list[0] ? String(list[0].id) : ''));
      }
      if (admRes.ok) {
        const aj = await admRes.json();
        setAdmins(aj.schoolAdmins || []);
        setMaxPerSchool(aj.maxPerSchool || 3);
      }
    } catch {
      // Quiet fallback
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedCount = admins.filter(
    (a) => String(a.schoolId) === selectedSchoolId && a.status === 'Active'
  ).length;
  const schoolFull = selectedCount >= maxPerSchool;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await authFetch('/api/school-admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: Number(selectedSchoolId),
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not add school admin.');
      setAdmins((prev) => [...prev, json.schoolAdmin]);
      setFullName('');
      setEmail('');
      onNotify(
        `Added School Admin for ${json.schoolAdmin.schoolName}. Login ID: ${json.schoolAdmin.accessCode}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add school admin.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (row: SchoolAdminRow) => {
    setBusy(true);
    setError('');
    try {
      const res = await authFetch(`/api/school-admins/${row.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Could not remove school admin.');
      }
      setAdmins((prev) => prev.filter((a) => a.id !== row.id));
      onNotify(`Removed ${row.fullName} from ${row.schoolName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove school admin.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#3A7D5C] font-medium mb-1">
            Visited School Coordinators · Up to {maxPerSchool} School Admins per School
          </p>
          <h2 className="font-serif text-2xl text-[#1E4634]">School Admins Directory</h2>
          <p className="text-xs text-[#4B6E5C] mt-1">
            Assign 2–3 teachers or coordinators from each school we visit. They sign in via Admin Login and can only view their own school and students.
          </p>
        </div>
      </div>

      {isMainAdmin && (
        <form
          onSubmit={handleAdd}
          className="bg-white border border-[#C8DFD2] rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E4634]">
              <School className="w-4 h-4 text-[#3A7D5C]" />
              <span>Add School Admin</span>
            </div>
            {selectedSchoolId && (
              <span className="text-xs text-[#4B6E5C] font-mono tabular-nums">
                {selectedCount} / {maxPerSchool} slots used for selected school
              </span>
            )}
          </div>

          <div className="grid md:grid-cols-4 gap-3">
            <select
              required
              value={selectedSchoolId}
              onChange={(e) => setSelectedSchoolId(e.target.value)}
              className="px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-xs text-[#1E4634] focus:outline-none focus:border-[#3A7D5C]"
            >
              {schools.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} ({s.cityVillage})
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Teacher / coordinator name"
              className="px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-xs text-[#1E4634] focus:outline-none focus:border-[#3A7D5C]"
            />

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="school.admin@email.com"
              className="px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-xs text-[#1E4634] focus:outline-none focus:border-[#3A7D5C]"
            />

            <button
              type="submit"
              disabled={busy || schoolFull || !selectedSchoolId}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{schoolFull ? 'School Limit (3) Full' : 'Add & Generate ID'}</span>
            </button>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]">
              {error}
            </div>
          )}
        </form>
      )}

      <div className="bg-white border border-[#C8DFD2] rounded-xl overflow-hidden">
        {admins.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#4B6E5C]">
            No school admins assigned yet. Add 2–3 admins for any visited school above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F1F8F4] border-b border-[#C8DFD2] text-[11px] text-[#4B6E5C]">
                  <th className="py-3 px-5 font-medium">School</th>
                  <th className="py-3 px-4 font-medium">Admin Name &amp; Email</th>
                  {isMainAdmin && <th className="py-3 px-4 font-medium">School Login ID</th>}
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5F2EB] text-xs">
                {admins.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F6FAF7]">
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-[#1E4634]">{a.schoolName}</div>
                      <div className="text-[11px] font-mono text-[#4B6E5C]">{a.schoolCode}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#1E4634]">{a.fullName}</div>
                      <div className="text-[#4B6E5C]">{a.email}</div>
                    </td>
                    {isMainAdmin && (
                      <td className="py-3.5 px-4 font-mono text-[11px] text-[#1E4634] select-all">
                        {a.accessCode || '—'}
                      </td>
                    )}
                    <td className="py-3.5 px-5 text-right">
                      {isMainAdmin ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRemove(a)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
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
        )}
      </div>
    </div>
  );
}
