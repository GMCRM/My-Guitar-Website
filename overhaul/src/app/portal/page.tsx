'use client';

import { apiFetch } from '@/lib/apiFetch';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  DocumentTextIcon,
  CheckIcon,
  CalendarDaysIcon,
  AcademicCapIcon,
  EyeIcon,
  XMarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon,
  MusicalNoteIcon,
  SpeakerWaveIcon,
  HeartIcon,
  ShareIcon,
  ArrowTopRightOnSquareIcon,
  ForwardIcon,
  BackwardIcon,
  FireIcon,
  WrenchScrewdriverIcon,
  StopIcon
} from '@heroicons/react/24/outline';
import Navigation from '@/components/Navigation';
import HopGroup from '@/components/motion/HopGroup';
import GuitarPractice from '@/components/portal/GuitarPractice';
import GuitarLeaderboard from '@/components/portal/GuitarLeaderboard';
import ClassTotalPractice from '@/components/portal/ClassTotalPractice';
import PracticeTracker from '@/components/portal/PracticeTracker';
import GuitarTuner from '@/components/portal/GuitarTuner';
import LessonVideos from '@/components/portal/LessonVideos';
import MaterialsPanel from '@/components/portal/materials/MaterialsPanel';
import { AssignmentTools, MaterialTools, PlayAlongTools, VideoTools } from '@/components/portal/teacher/TeacherTools';
import { usePracticeLog } from '@/hooks/usePracticeLog';
import { todayKey } from '@/lib/practiceStats';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

type PortalMode = 'student-self' | 'super-admin-preview' | 'teacher-assigned-readonly';

type PortalTab = 'habits' | 'materials' | 'schedule' | 'practice' | 'videos' | 'tuner';

// Ordered by how often students use them: logging practice comes first.
const PORTAL_TABS: { id: PortalTab; label: string; icon: typeof FireIcon }[] = [
  { id: 'habits', label: 'Today', icon: FireIcon },
  { id: 'materials', label: 'Materials', icon: DocumentTextIcon },
  { id: 'schedule', label: 'Assignments', icon: CalendarDaysIcon },
  { id: 'practice', label: 'Play along', icon: PlayIcon },
  { id: 'videos', label: 'Videos', icon: SpeakerWaveIcon },
  { id: 'tuner', label: 'Tuner', icon: WrenchScrewdriverIcon },
];

const StudentPortal = () => {
  const router = useRouter();
  const [materials, setMaterials] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [portalMode, setPortalMode] = useState<PortalMode>('student-self');
  const [accessError, setAccessError] = useState<string>('');
  // A new visit always opens on Today (practice logging). Within a visit, the
  // chosen tab survives a refresh.
  const [activeTab, setActiveTab] = useState<PortalTab>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('studentPortalActiveTab');
      if (saved && PORTAL_TABS.some((tab) => tab.id === saved)) return saved as PortalTab;
    }
    return 'habits';
  });
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(false);
  const [classTotalVisible, setClassTotalVisible] = useState(false);
  const [practiceVersion, setPracticeVersion] = useState(0);
  const isAdminMode = portalMode !== 'student-self';
  const isTeacherReadOnlyMode = portalMode === 'teacher-assigned-readonly';
  const currentStudentId: string | null = isAdminMode ? selectedStudentId || null : user?.id ?? null;
  const practiceLog = usePracticeLog({
    studentId: currentStudentId,
    viewingAsTeacher: isAdminMode,
    readOnly: isTeacherReadOnlyMode,
  });

  // Persist active tab to localStorage
  useEffect(() => {
    sessionStorage.setItem('studentPortalActiveTab', activeTab);
  }, [activeTab]);

  const resolvePortalModeAndLoadData = async (currentUser: User) => {
    setAccessError('');

    try {
      const response = await apiFetch(`/api/admin/students?userEmail=${encodeURIComponent(currentUser.email || '')}`);

      if (!response.ok) {
        setPortalMode('student-self');
        setStudents([]);
        setSelectedStudentId('');
        setMaterials([]);
        setAssignments([]);
        setVideos([]);
        loadStudentData(currentUser.id);
        return;
      }

      const result = await response.json();
      const availableStudents = result.data || [];
      const actor = result.actor || {};

      if (actor.isSuperAdmin) {
        setPortalMode('super-admin-preview');
      } else if (actor.isTeacher && actor.allowPortalStudentSelector) {
        setPortalMode('teacher-assigned-readonly');
      } else {
        setPortalMode('student-self');
        setStudents([]);
        setSelectedStudentId('');
        setMaterials([]);
        setAssignments([]);
        setVideos([]);
        loadStudentData(currentUser.id);
        return;
      }

      setStudents(availableStudents);

      if (availableStudents.length > 0) {
        const firstStudentId = availableStudents[0].id;
        setSelectedStudentId(firstStudentId);
        loadStudentDataViaAPI(firstStudentId, currentUser);
        loadLeaderboardOptInStatus(firstStudentId);
      } else {
        setSelectedStudentId('');
        setMaterials([]);
        setAssignments([]);
        setVideos([]);
      }
    } catch (error) {
      console.error('Error resolving portal mode:', error);
      setAccessError('Unable to load teacher preview right now. Showing your student portal instead.');
      setPortalMode('student-self');
      setStudents([]);
      setSelectedStudentId('');
      setMaterials([]);
      setAssignments([]);
      setVideos([]);
      loadStudentData(currentUser.id);
    }
  };

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
      
      if (user) {
        resolvePortalModeAndLoadData(user);
      }
    };

    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        if (session?.user) {
          resolvePortalModeAndLoadData(session.user);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [supabase.auth]);

  // Fetch leaderboard opt-in status when user changes or admin selects a student
  useEffect(() => {
    const studentIdToCheck = isAdminMode && selectedStudentId ? selectedStudentId : user?.id;
    if (!studentIdToCheck) {
      setLeaderboardOptIn(false);
      return;
    }

    loadLeaderboardOptInStatus(studentIdToCheck);
  }, [user, isAdminMode, selectedStudentId]);


  // Load students list for admin mode
  const loadLeaderboardOptInStatus = async (studentId: string) => {
    if (!studentId) {
      setLeaderboardOptIn(false);
      setClassTotalVisible(false);
      return;
    }

    try {
      const response = await apiFetch(`/api/student/settings?studentId=${studentId}`, { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        console.log('Leaderboard opt-in status for student:', studentId, '=', data.leaderboard_opt_in);
        setLeaderboardOptIn(data.leaderboard_opt_in || false);
        setClassTotalVisible(data.class_total_visible || false);
      } else {
        console.log('Failed to fetch opt-in status, response not ok');
        setLeaderboardOptIn(false);
        setClassTotalVisible(false);
      }
    } catch (error) {
      console.error('Error fetching leaderboard opt-in status:', error);
      setLeaderboardOptIn(false);
      setClassTotalVisible(false);
    }
  };

  // Load student data via API for admin mode (bypasses RLS issues)
  const loadStudentDataViaAPI = async (studentId: string, actorUser?: User | null) => {
    const currentUser = actorUser || user;
    if (!currentUser) return;
    
    try {
      console.log('Loading student data via API for student ID:', studentId);
      const response = await apiFetch(`/api/admin/materials?studentId=${studentId}&userEmail=${encodeURIComponent(currentUser.email || '')}`);
      const result = await response.json();

      console.log('API materials response:', result);

      if (response.ok) {
        console.log('Setting materials from API:', result.data?.length || 0, 'items');
        setMaterials(result.data || []);
      } else {
        console.error('Error loading materials via API:', result.error);
        setMaterials([]);
      }

      // Load assignments via API (for admin mode)
      const assignmentsResponse = await apiFetch(`/api/admin/assignments?studentId=${studentId}&userEmail=${encodeURIComponent(currentUser.email || '')}`);
      
      if (assignmentsResponse.ok) {
        const assignmentsResult = await assignmentsResponse.json();
        if (assignmentsResult.success) {
          setAssignments(assignmentsResult.data || []);
        } else {
          console.error('Error loading assignments via API:', assignmentsResult.error);
          setAssignments([]);
        }
      } else {
        console.error('Error loading assignments via API:', assignmentsResponse.statusText);
        setAssignments([]);
      }

      // Load videos via API (for admin mode)
      const videosResponse = await apiFetch(`/api/admin/videos?studentId=${studentId}&userEmail=${encodeURIComponent(currentUser.email || '')}`);
      
      if (videosResponse.ok) {
        const videosResult = await videosResponse.json();
        if (videosResult.success) {
          setVideos(videosResult.data || []);
        } else {
          console.error('Error loading videos via API:', videosResult.error);
          setVideos([]);
        }
      } else {
        console.error('Error loading videos via API:', videosResponse.statusText);
        setVideos([]);
      }
    } catch (error) {
      console.error('Error loading student data via API:', error);
      setMaterials([]);
      setAssignments([]);
      setVideos([]);
    }
  };

  // Handle student selection change in admin mode
  const handleStudentChange = (studentId: string) => {
    setSelectedStudentId(studentId);
    loadStudentDataViaAPI(studentId);
    loadLeaderboardOptInStatus(studentId);
  };

  const loadStudentData = async (userId: string) => {
    try {
      console.log('Loading student data for user ID:', userId);
      
      // Load materials via student API
      const materialsResponse = await apiFetch(`/api/student/materials?studentId=${userId}`);
      
      if (materialsResponse.ok) {
        const materialsResult = await materialsResponse.json();
        if (materialsResult.success) {
          console.log('Setting materials:', materialsResult.data?.length || 0, 'items');
          setMaterials(materialsResult.data || []);
        } else {
          console.error('Error loading materials:', materialsResult.error);
          setMaterials([]);
        }
      } else {
        console.error('Error loading materials:', materialsResponse.statusText);
        setMaterials([]);
      }

      // Load assignments via student API
      const assignmentsResponse = await apiFetch(`/api/student/assignments?studentId=${userId}`);
      
      if (assignmentsResponse.ok) {
        const assignmentsResult = await assignmentsResponse.json();
        if (assignmentsResult.success) {
          setAssignments(assignmentsResult.data || []);
        } else {
          console.error('Error loading assignments:', assignmentsResult.error);
          setAssignments([]);
        }
      } else {
        console.error('Error loading assignments:', assignmentsResponse.statusText);
        setAssignments([]);
      }

      // Load videos via student API
      const videosResponse = await apiFetch(`/api/student/videos?studentId=${userId}`);
      
      if (videosResponse.ok) {
        const videosResult = await videosResponse.json();
        if (videosResult.success) {
          setVideos(videosResult.data || []);
        } else {
          console.error('Error loading videos:', videosResult.error);
          setVideos([]);
        }
      } else {
        console.error('Error loading videos:', videosResponse.statusText);
        setVideos([]);
      }
    } catch (error) {
      console.error('Error loading student data:', error);
    }
  };

  const toggleAssignmentComplete = async (assignmentId: string, completed: boolean) => {
    if (isTeacherReadOnlyMode) {
      return;
    }

    try {
      if (isAdminMode && selectedStudentId) {
        // Admin mode - use admin API
        const userEmail = encodeURIComponent(user?.email || '');
        const response = await apiFetch(`/api/admin/assignments?userEmail=${userEmail}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            assignmentId,
            completed: !completed
          })
        });

        if (!response.ok) {
          throw new Error('Failed to update assignment');
        }

        const result = await response.json();
        if (!result.success) {
          throw new Error(result.error || 'Failed to update assignment');
        }

        // Reload assignments
        loadStudentDataViaAPI(selectedStudentId);
      } else if (user) {
        // Student mode - use student API
        const response = await apiFetch(`/api/student/assignments?studentId=${user.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            assignmentId,
            completed: !completed
          })
        });

        if (!response.ok) {
          throw new Error('Failed to update assignment');
        }

        const result = await response.json();
        if (!result.success) {
          throw new Error(result.error || 'Failed to update assignment');
        }

        // Reload assignments
        loadStudentData(user.id);
      }
    } catch (error) {
      console.error('Error updating assignment:', error);
    }
  };

  const getStudentDisplayName = (student: any) => {
    const firstName = student?.user_metadata?.first_name || student?.first_name || '';
    const lastName = student?.user_metadata?.last_name || student?.last_name || '';
    const fullName = `${firstName} ${lastName}`.trim();
    if (fullName) return fullName;
    const shortId = String(student?.id || '').slice(0, 6);
    return shortId ? `Student ${shortId}` : 'Student';
  };

  // In the admin preview the teacher can add things for the student right here.
  const selectedStudent = students.find((s) => s.id === selectedStudentId);
  const teacherTools =
    portalMode === 'super-admin-preview' && selectedStudentId && user?.email
      ? {
          studentId: selectedStudentId,
          studentName: selectedStudent?.user_metadata?.first_name || selectedStudent?.first_name || getStudentDisplayName(selectedStudent),
          userEmail: user.email as string,
          onChanged: () => loadStudentDataViaAPI(selectedStudentId),
        }
      : null;

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/');
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="portal-page min-h-screen flex items-center justify-center">
        <div className="text-lg portal-muted">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <>
      <Navigation />
      <div className="portal-page min-h-screen">
        <div className="mx-auto max-w-5xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
          <header className="mb-4">
            <h1 className="text-2xl font-semibold sm:text-3xl portal-ink">
              {portalMode === 'super-admin-preview'
                ? 'Student portal: admin preview'
                : portalMode === 'teacher-assigned-readonly'
                ? 'Student portal: teacher view'
                : (() => {
                    const first = user?.user_metadata?.first_name;
                    return first ? `Welcome back, ${first}` : 'Welcome back';
                  })()}
            </h1>
          </header>

          {accessError && (
            <div className="mb-6 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 px-4 py-3">
              {accessError}
            </div>
          )}

          {isTeacherReadOnlyMode && (
            <div className="mb-6 rounded-lg bg-blue-100 border border-blue-300 text-blue-900 px-4 py-3">
              Teacher read-only mode is enabled. You can view assigned student portal content, but you cannot change progress here.
            </div>
          )}

          {/* Admin Student Selector */}
          {isAdminMode && (
            <div className="portal-card mb-6 rounded-2xl p-4">
              <div className="flex flex-wrap items-center gap-3">
                <label className="font-semibold portal-ink" htmlFor="portal-student-select">
                  {portalMode === 'super-admin-preview' ? 'Preview Student Portal for:' : 'View Assigned Student:'}
                </label>
                <select
                  id="portal-student-select"
                  value={selectedStudentId}
                  onChange={(e) => handleStudentChange(e.target.value)}
                  className="px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                >
                  <option value="">Select a student...</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {getStudentDisplayName(student)}
                    </option>
                  ))}
                </select>
                {selectedStudentId && (
                  <span className="text-sm portal-muted">
                    (Viewing as: {(() => {
                      const student = students.find(s => s.id === selectedStudentId);
                      if (!student) return 'Unknown Student';
                      return getStudentDisplayName(student);
                    })()})
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Show content only if: not admin mode OR admin mode with student selected */}
          {(!isAdminMode || selectedStudentId) ? (
            <>
              {/* Tab Navigation: every tool visible at once. A 3x2 grid of tiles on
                  phones (a scrolling row hid the last three), one row on wider screens. */}
              <HopGroup
                role="tablist"
                aria-label="Portal sections"
                activeKey={activeTab}
                pillClassName="rounded-2xl bg-[var(--portal-forest)] sm:rounded-full"
                className="mb-6 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-1"
              >
                {PORTAL_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    data-hop-active={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className="portal-tab portal-tab-tile flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[13px] font-semibold leading-tight sm:min-h-11 sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:text-base"
                  >
                    <tab.icon className="hop-content h-6 w-6 sm:h-5 sm:w-5" aria-hidden="true" />
                    <span className="hop-content">{tab.label}</span>
                  </button>
                ))}
              </HopGroup>

              {/* Tab Content */}
              {activeTab === 'materials' && teacherTools && <MaterialTools key={teacherTools.studentId} {...teacherTools} materials={materials} />}
              {activeTab === 'materials' && currentStudentId && (
                <MaterialsPanel
                  materials={materials}
                  studentId={currentStudentId}
                  practice={{
                    loggedToday: practiceLog.days.has(todayKey()),
                    readOnly: isTeacherReadOnlyMode,
                    onLog: () => practiceLog.setDay(todayKey(), true),
                  }}
                />
              )}

              {activeTab === 'videos' && teacherTools && <VideoTools key={teacherTools.studentId} {...teacherTools} videos={videos} />}
              {activeTab === 'videos' &&
                (videos.length === 0 ? (
                  <section className="portal-card rounded-3xl px-5 py-10 text-center" aria-label="Videos">
                    <PlayIcon className="mx-auto mb-3 h-12 w-12 portal-muted" aria-hidden="true" />
                    <p className="portal-ink">No videos yet.</p>
                    <p className="mt-1 text-sm portal-muted">Lesson videos from your teacher will show up here.</p>
                  </section>
                ) : (
                  currentStudentId && <LessonVideos videos={videos} studentId={currentStudentId} viewingAsTeacher={isAdminMode} />
                ))}

              {activeTab === 'schedule' && teacherTools && <AssignmentTools key={teacherTools.studentId} {...teacherTools} assignments={assignments} />}
              {activeTab === 'schedule' && (
                <section className="portal-card rounded-3xl p-5 sm:p-8" aria-labelledby="assignments-heading">
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 id="assignments-heading" className="text-xl font-semibold portal-ink">Assignments</h2>
                    {assignments.length > 0 && (
                      <p className="text-sm portal-muted">
                        {assignments.filter((a) => a.completed).length} of {assignments.length} done
                      </p>
                    )}
                  </div>

                  {isTeacherReadOnlyMode && (
                    <p className="mt-2 text-sm portal-muted">Read-only view: only the student can check these off.</p>
                  )}

                  {assignments.length === 0 ? (
                    <div className="py-10 text-center">
                      <CalendarDaysIcon className="mx-auto mb-3 h-12 w-12 portal-muted" aria-hidden="true" />
                      <p className="portal-ink">No assignments yet.</p>
                      <p className="mt-1 text-sm portal-muted">What to work on this week will show up here.</p>
                    </div>
                  ) : (
                    <ul className="mt-5 space-y-3">
                      {[...assignments]
                        .sort((a, b) => Number(Boolean(a.completed)) - Number(Boolean(b.completed)))
                        .map((assignment) => (
                          <li key={assignment.id}>
                            <button
                              type="button"
                              onClick={() => toggleAssignmentComplete(assignment.id, assignment.completed)}
                              disabled={isTeacherReadOnlyMode}
                              aria-pressed={Boolean(assignment.completed)}
                              className={`flex w-full items-start gap-4 rounded-2xl border p-4 text-left ${
                                assignment.completed
                                  ? 'border-transparent bg-[var(--portal-paper)]'
                                  : 'border-[var(--portal-line)] bg-white hover:border-[var(--portal-forest)]'
                              } disabled:cursor-default`}
                            >
                              <span
                                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                                  assignment.completed
                                    ? 'border-[var(--portal-forest)] bg-[var(--portal-forest)] text-white'
                                    : 'border-[#a89a85]'
                                }`}
                                aria-hidden="true"
                              >
                                {assignment.completed && <CheckIcon className="h-4 w-4" strokeWidth={3} />}
                              </span>
                              <span className="min-w-0">
                                <span className={`block text-base font-semibold ${assignment.completed ? 'portal-muted line-through decoration-1' : 'portal-ink'}`}>
                                  {assignment.title}
                                </span>
                                {assignment.description && (
                                  <span className="mt-1 block whitespace-pre-wrap text-sm portal-muted">{assignment.description}</span>
                                )}
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              )}

              {activeTab === 'habits' && (
                <PracticeTracker log={practiceLog}>
                  {classTotalVisible && currentStudentId && (
                    <ClassTotalPractice studentId={currentStudentId} refreshKey={practiceLog.version} />
                  )}
                  {leaderboardOptIn && currentStudentId ? (
                    <GuitarLeaderboard studentId={currentStudentId} refreshKey={practiceLog.version} />
                  ) : !isAdminMode ? (
                    <p className="portal-card rounded-3xl p-5 text-center portal-muted">
                      Want to see how you rank? Ask your teacher to turn on the leaderboard for you.
                    </p>
                  ) : null}
                </PracticeTracker>
              )}

              {activeTab === 'tuner' && <GuitarTuner />}

              {/* Practice Tab */}
              {activeTab === 'practice' && teacherTools && (
                <PlayAlongTools
                  key={teacherTools.studentId}
                  studentId={teacherTools.studentId}
                  studentName={teacherTools.studentName}
                  onChanged={() => setPracticeVersion((v) => v + 1)}
                />
              )}
              {activeTab === 'practice' && (
                <GuitarPractice key={`${currentStudentId}-${practiceVersion}`} userId={isAdminMode && selectedStudentId ? selectedStudentId : (user?.id || '')} />
              )}
            </>
          ) : (
            /* Show message when admin hasn't selected a student */
            <div className="text-center py-12 portal-ink">
              <AcademicCapIcon className="h-16 w-16 mx-auto mb-4 portal-muted" />
              <h2 className="text-xl font-semibold mb-2">Select a Student</h2>
              <p className="opacity-80">Choose a student from the dropdown above to preview their portal view.</p>
            </div>
          )}

          {/* Material Viewer Modal */}
        </div>
      </div>
    </>
  );
};

export default StudentPortal;
