import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Compass,
  ExternalLink,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  PlayCircle,
  RefreshCw,
  Route,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import type { InterestDTO } from '../types.ts';
import type { StudentSessionData } from './WelcomeHub.tsx';
import { EditorialImage } from './EditorialImage.tsx';
import {
  getInterestPhoto,
  getSimpleDescription,
  STUDENT_PATHWAY_STEPS,
} from '../lib/interestPhotos.ts';

interface AdminContact {
  id: number;
  fullName: string;
  email: string;
  assignedRegion: string | null;
}

interface StudentOpportunity {
  id: number;
  name: string;
  category: string;
  description: string;
  interestId: number | null;
  interestName: string | null;
  eligibility: string;
  ageRequirement: string | null;
  location: string;
  deadline: string | null;
}

interface StudentResource {
  id: number;
  title: string;
  description: string;
  interestId: number | null;
  interestName: string | null;
  gradeRange: string;
  difficultyLevel: string;
  language: string;
  resourceType: string;
  instructions: string | null;
}

interface LearnChannel {
  name: string;
  type: string;
  description: string;
  url: string;
  whyBest: string;
}

interface LearnResponse {
  interest: string;
  summary: string;
  channels: LearnChannel[];
  sources: { title: string; url: string }[];
  updatedAt: string;
}

interface LocalEventItem {
  title: string;
  category: string;
  dateOrSchedule: string;
  venue: string;
  description: string;
  url: string;
}

interface LocalEventsResponse {
  locationLabel: string;
  summary: string;
  events: LocalEventItem[];
  sources: { title: string; url: string }[];
  updatedAt: string;
}

interface Props {
  session: StudentSessionData;
  onSessionUpdate: (next: StudentSessionData) => void;
  onSignOut: () => void;
}

export function StudentPortal({ session, onSessionUpdate, onSignOut }: Props) {
  const [tab, setTab] = useState<'interests' | 'pathway' | 'opportunities' | 'admins'>('interests');
  const [interests, setInterests] = useState<InterestDTO[]>([]);
  const [opportunities, setOpportunities] = useState<StudentOpportunity[]>([]);
  const [resources, setResources] = useState<StudentResource[]>([]);
  const [admins, setAdmins] = useState<AdminContact[]>([]);

  const [selectedIds, setSelectedIds] = useState<number[]>(
    session.student.interestIds.length
      ? session.student.interestIds
      : session.student.primaryInterestId
        ? [session.student.primaryInterestId]
        : []
  );
  const [savingInterests, setSavingInterests] = useState(false);
  const [toast, setToast] = useState('');

  // Live "Learn" YouTube Channel modal
  const [learnTopic, setLearnTopic] = useState<string | null>(null);
  const [learnData, setLearnData] = useState<LearnResponse | null>(null);
  const [learnLoading, setLearnLoading] = useState(false);
  const [learnError, setLearnError] = useState('');

  // Live Local Events near school location
  const [localEventsData, setLocalEventsData] = useState<LocalEventsResponse | null>(null);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState('');

  // Message Admins form
  const [selectedAdminName, setSelectedAdminName] = useState('');
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgSent, setMsgSent] = useState('');

  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast((p) => (p === m ? '' : p)), 3000);
  };

  useEffect(() => {
    Promise.all([
      fetch('/api/public/interests').then((r) => r.json()),
      fetch('/api/public/opportunities').then((r) => r.json()),
      fetch('/api/public/resources').then((r) => r.json()),
      fetch('/api/public/admins').then((r) => r.json()),
    ])
      .then(([intRes, oppRes, resRes, admRes]) => {
        setInterests(intRes.interests || []);
        setOpportunities(oppRes.opportunities || []);
        setResources(resRes.resources || []);
        setAdmins(admRes.admins || []);
      })
      .catch(() => {});
  }, []);

  const openLearnPanel = async (interestName: string, refresh = false) => {
    setLearnTopic(interestName);
    setLearnLoading(true);
    setLearnError('');
    if (!refresh) setLearnData(null);
    try {
      const qs = new URLSearchParams({ interest: interestName });
      if (refresh) qs.set('refresh', '1');
      const res = await fetch(`/api/student/learn?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load YouTube channels right now.');
      setLearnData(json as LearnResponse);
    } catch (err) {
      setLearnError(err instanceof Error ? err.message : 'Unable to search learning channels.');
    } finally {
      setLearnLoading(false);
    }
  };

  const fetchLocalEvents = async (refresh = false) => {
    setEventsLoading(true);
    setEventsError('');
    try {
      const url = refresh ? '/api/student/local-events?refresh=1' : '/api/student/local-events';
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load local events right now.');
      setLocalEventsData(json as LocalEventsResponse);
    } catch (err) {
      setEventsError(err instanceof Error ? err.message : 'Unable to search local events.');
    } finally {
      setEventsLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'opportunities' && !localEventsData && !eventsLoading && !eventsError) {
      fetchLocalEvents(false);
    }
  }, [tab]);

  const toggleInterest = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id].slice(0, 8)
    );
  };

  const saveInterests = async () => {
    if (selectedIds.length === 0) return;
    setSavingInterests(true);
    try {
      const res = await fetch('/api/student/interests', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          primaryInterestId: selectedIds[0],
          interestIds: selectedIds,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not save interests.');
      onSessionUpdate({ token: session.token, student: json.student });
      setLocalEventsData(null); // Refresh local events for newly selected interests
      showToast('Your interests have been saved!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setSavingInterests(false);
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    setSendingMsg(true);
    setMsgSent('');
    try {
      const res = await fetch('/api/student/contact-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          adminName: selectedAdminName || undefined,
          message: msgText,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not send message.');
      setMsgSent(json.message);
      setMsgText('');
      setSelectedAdminName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send your message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const matchedResources = resources.filter(
    (r) => !r.interestId || selectedIds.includes(r.interestId)
  );
  const shownResources = matchedResources.length ? matchedResources : resources;

  const matchedOpps = opportunities.filter(
    (o) => !o.interestId || selectedIds.includes(o.interestId)
  );
  const shownOpps = matchedOpps.length ? matchedOpps : opportunities;

  const schoolLocation = [
    session.student.schoolCityVillage,
    session.student.schoolDistrict,
    session.student.schoolState,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="min-h-screen bg-[#F6FAF7] text-[#1E4634] flex flex-col">
      {/* Light-green Student Header */}
      <header className="sticky top-0 z-30 bg-[#E5F2EB]/95 backdrop-blur-sm border-b border-[#C8DFD2]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-serif text-xl text-[#1E4634] whitespace-nowrap shrink-0">
              ARVORA.20
            </span>
            <span className="hidden sm:inline text-xs text-[#4B6E5C] truncate">
              · Hi, {session.student.fullName}
            </span>
          </div>

          <button
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#C8DFD2] hover:border-[#3A7D5C] text-xs font-medium text-[#1E4634] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Friendly Welcome Banner */}
      <div className="max-w-6xl mx-auto w-full px-5 sm:px-8 pt-8 pb-4">
        <div className="bg-white border border-[#C8DFD2] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#4B6E5C] mb-1">
              Class {session.student.grade} · {session.student.schoolName} ({schoolLocation})
            </p>
            <h1 className="font-serif text-3xl text-[#1E4634]">
              Welcome, {session.student.fullName}!
            </h1>
            <p className="text-xs text-[#4B6E5C] mt-1">
              Login Email: <span className="text-[#1E4634] font-medium">{session.student.email}</span> · Student ID:{' '}
              <span className="font-mono font-medium text-[#1E4634] bg-[#E5F2EB] px-2 py-0.5 rounded">
                {session.student.studentCode}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => openLearnPanel(session.student.primaryInterestName)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-xs font-medium rounded-xl shrink-0 cursor-pointer"
          >
            <Youtube className="w-4 h-4" />
            <span>Learn {session.student.primaryInterestName}</span>
          </button>
        </div>

        {/* 4 Student-Only Tabs */}
        <div className="flex flex-wrap gap-2 mt-6">
          {[
            { id: 'interests', label: 'My Interests', icon: Sparkles },
            { id: 'pathway', label: 'Pathway to Grow', icon: Route },
            { id: 'opportunities', label: 'Events & Opportunities', icon: Compass },
            { id: 'admins', label: 'Contact 5 Admins', icon: MessageCircle },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#3A7D5C] text-white border-[#3A7D5C]'
                    : 'bg-white text-[#1E4634] border-[#C8DFD2] hover:border-[#3A7D5C]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Tab Body */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-5 sm:px-8 py-6">
        {tab === 'interests' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl text-[#1E4634]">Pick What You Like & Tap Learn!</h2>
                <p className="text-sm text-[#4B6E5C]">
                  Tap any card to select it, or press <strong>Learn</strong> to find the best YouTube channels and free websites for that topic.
                </p>
              </div>
              <button
                onClick={saveInterests}
                disabled={savingInterests}
                className="px-5 py-2.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-60 text-white text-xs font-medium rounded-lg shrink-0 cursor-pointer"
              >
                {savingInterests ? 'Saving...' : `Save My Interests (${selectedIds.length})`}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {interests.map((item) => {
                const picked = selectedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col bg-white rounded-2xl border overflow-hidden transition-all ${
                      picked
                        ? 'border-[#3A7D5C] ring-2 ring-[#3A7D5C]/25'
                        : 'border-[#C8DFD2] hover:border-[#3A7D5C]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleInterest(item.id)}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <div className="p-2.5 pb-0">
                        <EditorialImage
                          src={getInterestPhoto(item.slug)}
                          alt={item.name}
                          aspectClass="aspect-[4/3]"
                        />
                      </div>
                      <div className="p-4 pb-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-serif text-lg text-[#1E4634]">{item.name}</h3>
                          {picked && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3A7D5C]">
                              <Check className="w-3.5 h-3.5" /> Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#4B6E5C] leading-relaxed">
                          {getSimpleDescription(item.slug, item.description)}
                        </p>
                      </div>
                    </button>
                    <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-2 border-t border-[#E5F2EB] mt-auto">
                      <button
                        type="button"
                        onClick={() => toggleInterest(item.id)}
                        className="text-xs font-medium text-[#4B6E5C] hover:text-[#1E4634] cursor-pointer"
                      >
                        {picked ? 'Picked' : '+ Pick'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openLearnPanel(item.name)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-xs font-medium rounded-lg cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Learn</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'pathway' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl text-[#1E4634] mb-1">
                  Your Pathway to Develop Your Interests
                </h2>
                <p className="text-sm text-[#4B6E5C]">
                  Follow these 5 simple steps and tap any interest below to watch top YouTube lessons.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(session.student.selectedInterestNames.length
                  ? session.student.selectedInterestNames
                  : [session.student.primaryInterestName]
                ).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => openLearnPanel(name)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#E5F2EB] hover:bg-[#D4EADF] text-[#1E4634] text-xs font-medium rounded-lg cursor-pointer"
                  >
                    <Youtube className="w-3.5 h-3.5 text-[#3A7D5C]" />
                    <span>Learn {name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {STUDENT_PATHWAY_STEPS.map((st) => (
                <div
                  key={st.step}
                  className="bg-white border border-[#C8DFD2] rounded-2xl p-5 space-y-2"
                >
                  <div className="font-mono text-xs text-[#3A7D5C] font-medium">
                    Step {st.step}
                  </div>
                  <h3 className="font-serif text-lg text-[#1E4634] leading-snug">{st.title}</h3>
                  <p className="text-xs text-[#4B6E5C] leading-relaxed">{st.desc}</p>
                </div>
              ))}
            </div>

            <div className="space-y-4">
              <h3 className="font-serif text-xl text-[#1E4634]">
                Starter Guides & Activities For You
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {shownResources.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white border border-[#C8DFD2] rounded-2xl p-5 space-y-2 flex flex-col"
                  >
                    <p className="text-xs text-[#3A7D5C]">
                      {r.interestName || 'Discovery'} · {r.resourceType} · {r.difficultyLevel}
                    </p>
                    <h4 className="font-serif text-lg text-[#1E4634]">{r.title}</h4>
                    <p className="text-xs text-[#4B6E5C] leading-relaxed">{r.description}</p>
                    {r.instructions && (
                      <p className="text-xs text-[#1E4634] pt-2 border-t border-[#E5F2EB]">
                        How to try: {r.instructions}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openLearnPanel(r.interestName || session.student.primaryInterestName)
                      }
                      className="mt-auto pt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#3A7D5C] hover:underline cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Find YouTube channels for {r.interestName || 'this topic'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'opportunities' && (
          <div className="space-y-8">
            {/* Live Local Events near Student's School Location */}
            <div className="bg-white border border-[#C8DFD2] rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3A7D5C] mb-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Events Near {schoolLocation}</span>
                  </div>
                  <h2 className="font-serif text-2xl text-[#1E4634]">
                    Live Local Events Around Your School
                  </h2>
                  <p className="text-xs text-[#4B6E5C] mt-0.5">
                    Updated directly from live web search based on your school location and chosen interests.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchLocalEvents(true)}
                  disabled={eventsLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#3A7D5C] hover:bg-[#2F6A4D] disabled:opacity-60 text-white text-xs font-medium rounded-lg shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${eventsLoading ? 'animate-spin' : ''}`} />
                  <span>{eventsLoading ? 'Searching...' : 'Refresh Events'}</span>
                </button>
              </div>

              {eventsLoading && !localEventsData && (
                <div className="grid md:grid-cols-2 gap-4 animate-pulse">
                  {[1, 2, 3, 4].map((k) => (
                    <div key={k} className="h-32 bg-[#E5F2EB] rounded-xl" />
                  ))}
                </div>
              )}

              {eventsError && (
                <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]">
                  {eventsError}
                </div>
              )}

              {localEventsData && (
                <div className="space-y-4">
                  <p className="text-sm text-[#1E4634] bg-[#F1F8F4] border border-[#C8DFD2] rounded-xl p-4">
                    {localEventsData.summary}
                  </p>

                  {localEventsData.events.length > 0 && (
                    <div className="grid md:grid-cols-2 gap-4">
                      {localEventsData.events.map((ev, i) => (
                        <div
                          key={`${ev.title}-${i}`}
                          className="border border-[#C8DFD2] rounded-xl p-5 space-y-2 bg-[#F6FAF7]"
                        >
                          <div className="text-[11px] font-medium text-[#3A7D5C]">
                            {ev.category} · {ev.dateOrSchedule}
                          </div>
                          <h3 className="font-serif text-lg text-[#1E4634] leading-snug">
                            {ev.title}
                          </h3>
                          <p className="text-xs text-[#4B6E5C] leading-relaxed">{ev.description}</p>
                          <div className="pt-2 border-t border-[#C8DFD2] flex items-center justify-between gap-3 text-xs">
                            <span className="text-[#1E4634] truncate">{ev.venue}</span>
                            {ev.url && (
                              <a
                                href={ev.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#3A7D5C] font-medium shrink-0 hover:underline"
                              >
                                <span>Open</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {localEventsData.sources.length > 0 && (
                    <div className="pt-2 border-t border-[#E5F2EB] flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#4B6E5C]">
                      <span>Sources:</span>
                      {localEventsData.sources.slice(0, 4).map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-[#1E4634]"
                        >
                          {src.title.slice(0, 42)}
                        </a>
                      ))}
                      <span className="ml-auto">
                        Updated {new Date(localEventsData.updatedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Verified ARVORA.20 Opportunities */}
            <div className="space-y-4">
              <div>
                <h2 className="font-serif text-2xl text-[#1E4634] mb-1">
                  ARVORA.20 Partner Opportunities
                </h2>
                <p className="text-sm text-[#4B6E5C]">
                  Safe workshops, showcases, and mentorships picked for students in Grades 5–9.
                </p>
              </div>
              <div className="grid md:grid-cols-2 gap-5">
                {shownOpps.map((o) => (
                  <div
                    key={o.id}
                    className="bg-white border border-[#C8DFD2] rounded-2xl p-6 space-y-2"
                  >
                    <p className="text-xs text-[#3A7D5C]">
                      {o.category} · {o.interestName || 'All Interests'}
                    </p>
                    <h3 className="font-serif text-xl text-[#1E4634]">{o.name}</h3>
                    <p className="text-xs text-[#4B6E5C] leading-relaxed">{o.description}</p>
                    <div className="pt-3 border-t border-[#E5F2EB] text-xs text-[#1E4634] space-y-1">
                      <p>Who can join: {o.eligibility}</p>
                      <p>
                        Place: {o.location}
                        {o.deadline ? ` · Last Date: ${o.deadline}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'admins' && (
          <div className="space-y-8">
            <div>
              <h2 className="font-serif text-2xl text-[#1E4634] mb-1">
                Contact the 5 Admins
              </h2>
              <p className="text-sm text-[#4B6E5C]">
                Have a question, want help with your hobby, or want to join an event? Reach out to our 5 Admins anytime!
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {admins.map((admin, idx) => (
                <div
                  key={admin.id}
                  className="bg-white border border-[#C8DFD2] rounded-2xl p-5 space-y-2"
                >
                  <div className="text-xs text-[#3A7D5C] font-medium">
                    Admin {idx + 1} of 5
                  </div>
                  <h3 className="font-serif text-lg text-[#1E4634]">{admin.fullName}</h3>
                  <p className="text-xs text-[#4B6E5C]">{admin.assignedRegion || 'ARVORA.20 Guide'}</p>
                  <div className="pt-2 border-t border-[#E5F2EB] flex items-center gap-2 text-xs text-[#1E4634] break-all">
                    <Mail className="w-3.5 h-3.5 text-[#3A7D5C] shrink-0" />
                    <span>{admin.email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAdminName(admin.fullName)}
                    className="mt-2 text-xs font-medium text-[#3A7D5C] underline underline-offset-4 cursor-pointer"
                  >
                    Write to {admin.fullName.split(' ')[0]}
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-white border border-[#C8DFD2] rounded-2xl p-6 max-w-2xl">
              <h3 className="font-serif text-xl text-[#1E4634] mb-3">Send a Message</h3>
              {msgSent ? (
                <div className="p-4 rounded-xl bg-[#E5F2EB] text-sm text-[#1E4634]">
                  {msgSent}
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Which Admin would you like to message? (optional)
                    </label>
                    <select
                      value={selectedAdminName}
                      onChange={(e) => setSelectedAdminName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                    >
                      <option value="">Any of the 5 Admins</option>
                      {admins.map((a) => (
                        <option key={a.id} value={a.fullName}>
                          {a.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Your Message *</label>
                    <textarea
                      required
                      rows={3}
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      placeholder="Ask about YouTube channels, local events, or your next step..."
                      className="w-full px-3.5 py-2.5 bg-[#F6FAF7] border border-[#C8DFD2] rounded-lg text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingMsg}
                    className="px-5 py-2.5 bg-[#3A7D5C] hover:bg-[#2F6A4D] text-white text-sm font-medium rounded-lg cursor-pointer"
                  >
                    {sendingMsg ? 'Sending...' : 'Send Message'}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </main>

      {/* In-Page Learn Modal (Best YouTube Channels & Free Websites via Live Web Search) */}
      {learnTopic && (
        <div className="fixed inset-0 z-50 bg-[#1E4634]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#C8DFD2] rounded-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5F2EB] pb-4">
              <div>
                <p className="text-xs font-medium text-[#3A7D5C] mb-1">
                  Best Online Learning For Class {session.student.grade}
                </p>
                <h2 className="font-serif text-2xl text-[#1E4634]">
                  Learn {learnTopic}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openLearnPanel(learnTopic, true)}
                  disabled={learnLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#C8DFD2] hover:border-[#3A7D5C] rounded-lg cursor-pointer"
                  title="Refresh channels"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${learnLoading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setLearnTopic(null)}
                  className="p-1 text-[#4B6E5C] hover:text-[#1E4634] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {learnLoading && (
              <div className="space-y-3 py-4 animate-pulse">
                <div className="h-14 bg-[#E5F2EB] rounded-xl" />
                <div className="h-24 bg-[#F1F8F4] rounded-xl" />
                <div className="h-24 bg-[#F1F8F4] rounded-xl" />
                <p className="text-xs text-[#4B6E5C] text-center">
                  Finding the best YouTube channels and free websites for {learnTopic}...
                </p>
              </div>
            )}

            {learnError && (
              <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B] space-y-3">
                <p>{learnError}</p>
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                    `${learnTopic} for kids beginners`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#3A7D5C] text-white rounded-lg font-medium"
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Search {learnTopic} on YouTube</span>
                </a>
              </div>
            )}

            {!learnLoading && learnData && (
              <div className="space-y-5">
                <p className="text-sm text-[#1E4634] bg-[#F1F8F4] border border-[#C8DFD2] rounded-xl p-4">
                  {learnData.summary}
                </p>

                <div className="space-y-3">
                  {learnData.channels.map((ch, idx) => (
                    <a
                      key={`${ch.name}-${idx}`}
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-4 rounded-xl border border-[#C8DFD2] hover:border-[#3A7D5C] bg-[#F6FAF7] hover:bg-[#E5F2EB]/60 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-[#3A7D5C]">
                            {ch.type} · {ch.whyBest}
                          </div>
                          <h3 className="font-serif text-lg text-[#1E4634]">{ch.name}</h3>
                          <p className="text-xs text-[#4B6E5C] leading-relaxed">{ch.description}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#3A7D5C] text-white text-xs font-medium rounded-lg shrink-0">
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      </div>
                    </a>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#E5F2EB] flex flex-wrap items-center justify-between gap-3">
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                      `${learnTopic} tutorial for beginners class ${session.student.grade}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3A7D5C] hover:underline"
                  >
                    <Youtube className="w-4 h-4" />
                    <span>Explore more videos on YouTube</span>
                  </a>
                  {learnData.sources.length > 0 && (
                    <span className="text-[11px] text-[#4B6E5C]">
                      Verified via live web search
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#3A7D5C] text-white px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
