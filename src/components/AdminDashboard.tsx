import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, Download, Plus, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { DashboardOverviewDTO } from '../types.ts';

interface Props {
  onNavigateSection: (section: string) => void;
  onOpenSchool: (schoolId: number) => void;
  onTriggerAddSchool: () => void;
  onExportCsv: (type: 'schools' | 'students') => void;
}

export function AdminDashboard({
  onNavigateSection,
  onOpenSchool,
  onTriggerAddSchool,
  onExportCsv,
}: Props) {
  const [data, setData] = useState<DashboardOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/dashboard/overview');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load dashboard metrics.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#C8DFD2] rounded-xl" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-80 bg-white border border-[#C8DFD2] rounded-xl" />
          <div className="h-80 bg-white border border-[#C8DFD2] rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-[#C8DFD2] rounded-xl p-8 text-center">
        <p className="text-sm text-[#991B1B] mb-4">{error || 'No dashboard data available.'}</p>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const statItems = [
    { label: 'Total schools', value: data.stats.totalSchools, target: 'schools' },
    { label: 'Registered students', value: data.stats.totalStudents, target: 'students' },
    { label: 'Interest categories', value: data.stats.totalInterests, target: 'interests' },
    { label: 'Active learning journeys', value: data.stats.activeJourneys, target: 'journeys' },
    { label: 'Follow-ups required', value: data.stats.followUpsNeeded, target: 'schools' },
    { label: 'Resources assigned', value: data.stats.resourcesAssigned, target: 'resources' },
    { label: 'Activities completed', value: data.stats.activitiesCompleted, target: 'activities' },
  ];

  return (
    <div className="space-y-8">
      {/* Intro & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#4B6E5C] mb-1">Network Overview · Live PostgreSQL data</p>
          <h1 className="font-serif text-3xl text-[#1E4634]">ARVORA.20 Founder Dashboard</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onTriggerAddSchool}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add New School</span>
          </button>
          <button
            onClick={() => onNavigateSection('students')}
            className="px-4 py-2 bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-[#1E4634] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Students
          </button>
          <button
            onClick={() => onExportCsv('schools')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-[#1E4634] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
        {statItems.map((item) => (
          <button
            key={item.label}
            onClick={() => onNavigateSection(item.target)}
            className="text-left bg-white border border-[#C8DFD2] hover:border-[#3A7D5C]/35 rounded-xl p-4 transition-colors cursor-pointer"
          >
            <div className="text-xs text-[#4B6E5C] mb-2 leading-snug">{item.label}</div>
            <div className="font-mono text-2xl font-medium text-[#1E4634] tabular-nums">
              {item.value}
            </div>
          </button>
        ))}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#C8DFD2] rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-serif text-xl text-[#1E4634]">Student interest distribution</h2>
              <p className="text-xs text-[#4B6E5C]">Recorded selections across all active learners</p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.interestDistribution}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(25,55,47,0.08)" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#4B6E5C', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(25,55,47,0.12)' }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={138}
                  tick={{ fill: '#1E4634', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1E4634',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#FFFFFF',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Students" fill="#3A7D5C" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#C8DFD2] rounded-xl p-6">
          <div className="mb-5">
            <h2 className="font-serif text-xl text-[#1E4634]">Learning journey stages</h2>
            <p className="text-xs text-[#4B6E5C]">Flexible student progression across 6 stages</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.journeyStatusDistribution}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(25,55,47,0.08)" vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{ fill: '#4B6E5C', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(25,55,47,0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#4B6E5C', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1E4634',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#FFFFFF',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Journeys" fill="#6BAE8C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Schools & Recent Students */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-xl text-[#1E4634]">Recent school registrations</h2>
            <button
              onClick={() => onNavigateSection('schools')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4B6E5C] hover:text-[#1E4634] cursor-pointer"
            >
              <span>All schools</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#E5F2EB]">
            {data.recentSchools.map((s) => (
              <button
                key={s.id}
                onClick={() => onOpenSchool(s.id)}
                className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-[#F1F8F4] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#1E4634] truncate">{s.name}</div>
                  <div className="text-xs text-[#4B6E5C] truncate">
                    <span className="font-mono">{s.schoolCode}</span> · {s.district}, {s.state} · {s.status}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-sm text-[#1E4634] tabular-nums">
                    {s.studentCount}
                  </div>
                  <div className="text-[11px] text-[#4B6E5C]">students</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif text-xl text-[#1E4634]">Recent student registrations</h2>
            <button
              onClick={() => onNavigateSection('students')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#4B6E5C] hover:text-[#1E4634] cursor-pointer"
            >
              <span>Directory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#E5F2EB]">
            {data.recentStudents.map((st) => (
              <div
                key={st.id}
                className="py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#1E4634] truncate">{st.fullName}</div>
                  <div className="text-xs text-[#4B6E5C] truncate">
                    <span className="font-mono">{st.studentCode}</span> · Grade {st.grade} · {st.schoolName}
                  </div>
                </div>
                <div className="text-right shrink-0 text-xs text-[#4B6E5C]">
                  <div className="text-[#1E4634]">{st.primaryInterestName}</div>
                  <div>{st.journeyStage}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Upcoming Activities, Top Interests, Recent Team Activity */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
          <h2 className="font-serif text-xl text-[#1E4634] mb-4">Activities</h2>
          <div className="divide-y divide-[#E5F2EB]">
            {data.upcomingActivities.map((a) => (
              <div key={a.id} className="py-3">
                <div className="text-sm font-medium text-[#1E4634]">{a.title}</div>
                <div className="text-xs text-[#4B6E5C] mt-0.5">
                  {a.interestName} · {a.status} {a.deadline ? `· Due ${a.deadline}` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
          <h2 className="font-serif text-xl text-[#1E4634] mb-4">Top interests</h2>
          <div className="divide-y divide-[#E5F2EB]">
            {data.topInterests.map((item) => (
              <div key={item.name} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm text-[#1E4634] truncate">{item.name}</div>
                  <div className="text-xs text-[#4B6E5C]">{item.domainGroup}</div>
                </div>
                <span className="font-mono text-sm text-[#1E4634] tabular-nums shrink-0">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#C8DFD2] rounded-xl p-6">
          <h2 className="font-serif text-xl text-[#1E4634] mb-4">Recent team activity</h2>
          <div className="divide-y divide-[#E5F2EB]">
            {data.recentTeamActivity.slice(0, 5).map((log) => (
              <div key={log.id} className="py-2.5">
                <div className="text-xs text-[#1E4634] leading-snug">{log.summary}</div>
                <div className="text-[11px] text-[#4B6E5C] mt-0.5 truncate">
                  {log.actorEmail} · {new Date(log.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
