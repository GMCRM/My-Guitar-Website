'use client';

import { apiFetch } from '@/lib/apiFetch';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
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
  MicrophoneIcon,
  StopIcon
} from '@heroicons/react/24/outline';
import Navigation from '@/components/Navigation';
import GuitarPractice from '@/components/portal/GuitarPractice';
import GuitarLeaderboard from '@/components/portal/GuitarLeaderboard';
import ClassTotalPractice from '@/components/portal/ClassTotalPractice';
import PracticeTracker from '@/components/portal/PracticeTracker';
import MaterialsPanel from '@/components/portal/materials/MaterialsPanel';
import { usePracticeLog } from '@/hooks/usePracticeLog';
import { todayKey } from '@/lib/practiceStats';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

// YouTube API types
declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

// Guitar Tuner constants
const GUITAR_STRINGS = [
  { name: "E2", freq: 82.41 },
  { name: "A2", freq: 110.0 },
  { name: "D3", freq: 146.83 },
  { name: "G3", freq: 196.0 },
  { name: "B3", freq: 246.94 },
  { name: "E4", freq: 329.63 },
];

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
  const [currentVideoIndex, setCurrentVideoIndex] = useState(0);
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(false);
  const [classTotalVisible, setClassTotalVisible] = useState(false);
  const isAdminMode = portalMode !== 'student-self';
  const isTeacherReadOnlyMode = portalMode === 'teacher-assigned-readonly';
  const currentStudentId: string | null = isAdminMode ? selectedStudentId || null : user?.id ?? null;
  const practiceLog = usePracticeLog({
    studentId: currentStudentId,
    viewingAsTeacher: isAdminMode,
    readOnly: isTeacherReadOnlyMode,
  });

  // Guitar Tuner state
  const [tunerRunning, setTunerRunning] = useState(false);
  const [tunerStatus, setTunerStatus] = useState('Click Start to begin tuning');
  const [tunerSelectedTarget, setTunerSelectedTarget] = useState<string>('AUTO');
  const [tunerFrequency, setTunerFrequency] = useState<number | null>(null);
  const [tunerNote, setTunerNote] = useState<string>('—');
  const [tunerCents, setTunerCents] = useState<number>(0);
  const [tunerConfidence, setTunerConfidence] = useState<number>(0);
  const [tunerIsInTune, setTunerIsInTune] = useState(false);
  const [tunerIsSettling, setTunerIsSettling] = useState(false);
  const [tunerSupported, setTunerSupported] = useState(true);
  
  // Guitar Tuner refs (for audio objects that shouldn't trigger re-renders)
  const tunerAudioContextRef = useRef<AudioContext | null>(null);
  const tunerAnalyserRef = useRef<AnalyserNode | null>(null);
  const tunerMediaStreamRef = useRef<MediaStream | null>(null);
  const tunerTimeDataRef = useRef<Float32Array | null>(null);
  const tunerRafIdRef = useRef<number | null>(null);
  const tunerRunningRef = useRef<boolean>(false);
  const tunerSmoothedCentsRef = useRef<number>(0);
  const tunerFreqHistoryRef = useRef<number[]>([]);
  const tunerLastCentsRef = useRef<number>(0);
  const tunerVelocityRef = useRef<number>(0);
  const tunerConfidenceRef = useRef<number>(0);
  const tunerBeepContextRef = useRef<AudioContext | null>(null);
  const tunerMeterRef = useRef<HTMLDivElement | null>(null);

  // Guitar Tuner helper functions
  const getNearestString = useCallback((frequency: number) => {
    let best = GUITAR_STRINGS[0];
    let minDiff = Math.abs(frequency - best.freq);
    for (let i = 1; i < GUITAR_STRINGS.length; i++) {
      const diff = Math.abs(frequency - GUITAR_STRINGS[i].freq);
      if (diff < minDiff) {
        minDiff = diff;
        best = GUITAR_STRINGS[i];
      }
    }
    return best;
  }, []);

  const getTargetString = useCallback(() => {
    if (tunerSelectedTarget === 'AUTO') return null;
    return GUITAR_STRINGS.find((s) => s.name === tunerSelectedTarget) || null;
  }, [tunerSelectedTarget]);

  const frequencyToNoteName = useCallback((frequency: number) => {
    if (!frequency || frequency <= 0) return '—';
    const A4 = 440;
    const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const midi = Math.round(12 * Math.log2(frequency / A4) + 69);
    const note = NOTES[midi % 12];
    const octave = Math.floor(midi / 12) - 1;
    return `${note}${octave}`;
  }, []);

  const centsOff = useCallback((frequency: number, target: number) => {
    if (!frequency || !target || frequency <= 0 || target <= 0) return 0;
    return Math.round(1200 * Math.log2(frequency / target));
  }, []);

  const medianFilter = useCallback((value: number, history: number[], size = 5) => {
    history.push(value);
    if (history.length > size) history.shift();
    const sorted = [...history].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }, []);

  const correctOctave = useCallback((detected: number, target: number) => {
    let corrected = detected;
    while (corrected > target * 1.5) corrected /= 2;
    while (corrected < target * 0.75) corrected *= 2;
    return corrected;
  }, []);

  // Autocorrelation-based pitch detection
  const autoCorrelate = useCallback((buf: Float32Array, sampleRate: number) => {
    const SIZE = buf.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.005) return -1;

    const minPeriod = Math.floor(sampleRate / 500);
    const maxPeriod = Math.floor(sampleRate / 75);

    let r1 = 0, r2 = SIZE - 1;
    const thresh = 0.15;
    for (let i = 0; i < SIZE / 2; i++) {
      if (Math.abs(buf[i]) < thresh) {
        r1 = i;
        break;
      }
    }
    for (let i = 1; i < SIZE / 2; i++) {
      if (Math.abs(buf[SIZE - i]) < thresh) {
        r2 = SIZE - i;
        break;
      }
    }

    const trimmed = buf.slice(r1, r2);
    const newSize = trimmed.length;
    const autocorr = new Float32Array(newSize);

    for (let lag = 0; lag < newSize; lag++) {
      let sum = 0;
      for (let i = 0; i < newSize - lag; i++) sum += trimmed[i] * trimmed[i + lag];
      autocorr[lag] = sum;
    }

    const norm = autocorr[0];
    if (norm === 0) return -1;
    for (let i = 0; i < newSize; i++) autocorr[i] /= norm;

    let peakIndex = -1;
    let peakValue = 0;
    const searchStart = Math.max(minPeriod, 1);
    const searchEnd = Math.min(maxPeriod, newSize - 1);

    for (let i = searchStart; i < searchEnd; i++) {
      if (
        autocorr[i] > 0.4 &&
        autocorr[i] > autocorr[i - 1] &&
        autocorr[i] >= autocorr[i + 1] &&
        autocorr[i] > peakValue
      ) {
        peakValue = autocorr[i];
        peakIndex = i;
      }
    }

    if (peakIndex <= 0 || peakValue < 0.4) return -1;

    const x0 = peakIndex - 1;
    const x2 = peakIndex + 1;
    const y0 = autocorr[x0];
    const y1 = autocorr[peakIndex];
    const y2 = autocorr[x2];
    const denom = y0 - 2 * y1 + y2;
    const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
    const refined = peakIndex + shift;

    const freq = sampleRate / refined;
    if (!isFinite(freq) || freq <= 0 || freq < 70 || freq > 500) return -1;
    return freq;
  }, []);

  // Play reference beep
  const playReferenceBeep = useCallback(() => {
    const target = getTargetString();
    if (!target) {
      setTunerStatus('Select a string to play reference beep.');
      return;
    }

    let ctx = tunerBeepContextRef.current;
    if (!ctx || ctx.state === 'closed') {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      tunerBeepContextRef.current = ctx;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(target.freq, ctx.currentTime);

    gain.gain.setValueAtTime(0.0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.05);
    gain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 1.0);

    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.05);
    setTunerStatus(`Reference beep: ${target.name}`);
  }, [getTargetString]);

  // Tuner update loop
  const tunerUpdate = useCallback(() => {
    if (!tunerRunningRef.current) return;

    const analyser = tunerAnalyserRef.current;
    const audioContext = tunerAudioContextRef.current;
    const timeData = tunerTimeDataRef.current;

    if (!analyser || !audioContext || !timeData) return;

    analyser.getFloatTimeDomainData(timeData);
    let freq = autoCorrelate(timeData, audioContext.sampleRate);

    if (freq > 0) {
      const target = getTargetString();
      const base = target ? target : getNearestString(freq);

      if (target) {
        freq = correctOctave(freq, base.freq);
      }

      const filterSize = freq > 200 ? 4 : 7;
      freq = medianFilter(freq, tunerFreqHistoryRef.current, filterSize);

      const cents = centsOff(freq, base.freq);
      const noteName = frequencyToNoteName(freq);

      const baseDiff = Math.abs(cents - tunerSmoothedCentsRef.current);
      const isHighFreq = freq > 200;

      tunerVelocityRef.current = 0.7 * tunerVelocityRef.current + 0.3 * (cents - tunerLastCentsRef.current);
      tunerLastCentsRef.current = cents;

      const velocityFactor = Math.max(0.5, 1 - Math.abs(tunerVelocityRef.current) / 30);

      let alpha: number;
      if (target) {
        alpha = isHighFreq
          ? baseDiff > 15 ? 0.3 : 0.2
          : baseDiff > 15 ? 0.25 : 0.15;
        alpha *= velocityFactor;
      } else {
        alpha = (baseDiff > 10 ? 0.45 : 0.35) * velocityFactor;
      }

      tunerSmoothedCentsRef.current = tunerSmoothedCentsRef.current + alpha * (cents - tunerSmoothedCentsRef.current);
      const smoothedCents = tunerSmoothedCentsRef.current;

      const stability = 1 - Math.min(1, Math.abs(tunerVelocityRef.current) / 20);
      tunerConfidenceRef.current = 0.8 * tunerConfidenceRef.current + 0.2 * stability;
      const confidence = tunerConfidenceRef.current;

      const good = Math.abs(smoothedCents) <= 5 && confidence > 0.6;
      const settling = confidence < 0.5;

      setTunerFrequency(freq);
      setTunerNote(noteName);
      setTunerCents(Math.round(smoothedCents));
      setTunerConfidence(confidence);
      setTunerIsInTune(good);
      setTunerIsSettling(settling);

      const statusMsg = good ? 'In tune!' : settling ? 'Settling…' : 'Tuning…';
      setTunerStatus(statusMsg);
    } else {
      setTunerStatus('Listening… (no stable pitch)');
      setTunerCents(0);
      setTunerFrequency(null);
      setTunerNote('—');
      tunerSmoothedCentsRef.current = 0;
    }

    tunerRafIdRef.current = requestAnimationFrame(tunerUpdate);
  }, [autoCorrelate, centsOff, correctOctave, frequencyToNoteName, getNearestString, getTargetString, medianFilter]);

  // Start tuner
  const startTuner = useCallback(async () => {
    if (tunerRunningRef.current) return;

    try {
      setTunerStatus('Requesting microphone…');
      
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      tunerMediaStreamRef.current = stream;
      
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      tunerAudioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 4096;
      tunerAnalyserRef.current = analyser;
      tunerTimeDataRef.current = new Float32Array(analyser.fftSize);
      
      source.connect(analyser);
      
      tunerRunningRef.current = true;
      setTunerRunning(true);
      setTunerStatus('Listening…');
      
      tunerUpdate();
    } catch (err) {
      console.error(err);
      setTunerStatus('Microphone permission denied or unavailable.');
    }
  }, [tunerUpdate]);

  // Stop tuner
  const stopTuner = useCallback(() => {
    tunerRunningRef.current = false;
    setTunerRunning(false);

    if (tunerRafIdRef.current) {
      cancelAnimationFrame(tunerRafIdRef.current);
      tunerRafIdRef.current = null;
    }

    if (tunerMediaStreamRef.current) {
      for (const track of tunerMediaStreamRef.current.getTracks()) {
        track.stop();
      }
      tunerMediaStreamRef.current = null;
    }

    if (tunerAudioContextRef.current) {
      tunerAudioContextRef.current.close();
      tunerAudioContextRef.current = null;
    }

    setTunerStatus('Stopped');
    setTunerFrequency(null);
    setTunerNote('—');
    setTunerCents(0);
    setTunerConfidence(0);
    setTunerIsInTune(false);
    setTunerIsSettling(false);
    tunerSmoothedCentsRef.current = 0;
    tunerFreqHistoryRef.current = [];
    tunerLastCentsRef.current = 0;
    tunerVelocityRef.current = 0;
    tunerConfidenceRef.current = 0;
  }, []);

  // Handle string selection
  const selectTunerString = useCallback((stringName: string) => {
    setTunerSelectedTarget(stringName);
    tunerSmoothedCentsRef.current = 0;
    tunerFreqHistoryRef.current = [];
    tunerLastCentsRef.current = 0;
    tunerVelocityRef.current = 0;
    tunerConfidenceRef.current = 0;
  }, []);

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


  // Reset video index when videos change
  useEffect(() => {
    if (videos.length > 0 && currentVideoIndex >= videos.length) {
      setCurrentVideoIndex(0);
    }
  }, [videos, currentVideoIndex]);

  // Feature detection for tuner
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const supported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      setTunerSupported(supported);
      if (!supported) {
        setTunerStatus('getUserMedia not supported in this browser.');
      }
    }
  }, []);

  // Cleanup tuner when leaving the tab or unmounting
  useEffect(() => {
    if (activeTab !== 'tuner' && tunerRunning) {
      stopTuner();
    }
  }, [activeTab, tunerRunning, stopTuner]);

  // Cleanup tuner on unmount
  useEffect(() => {
    return () => {
      if (tunerRunningRef.current) {
        tunerRunningRef.current = false;
        if (tunerRafIdRef.current) {
          cancelAnimationFrame(tunerRafIdRef.current);
        }
        if (tunerMediaStreamRef.current) {
          for (const track of tunerMediaStreamRef.current.getTracks()) {
            track.stop();
          }
        }
        if (tunerAudioContextRef.current) {
          tunerAudioContextRef.current.close();
        }
        if (tunerBeepContextRef.current && tunerBeepContextRef.current.state !== 'closed') {
          tunerBeepContextRef.current.close();
        }
      }
    };
  }, []);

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

  const nextVideo = () => {
    if (videos.length > 0) {
      setCurrentVideoIndex((prev) => (prev + 1) % videos.length);
    }
  };

  const previousVideo = () => {
    if (videos.length > 0) {
      setCurrentVideoIndex((prev) => (prev - 1 + videos.length) % videos.length);
    }
  };

// Video Player Component (simplified version based on music page)
const VideoPlayer = ({ videos, currentIndex, onVideoChange }: any) => {
  const [player, setPlayer] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentKey, setCurrentKey] = useState(0);
  
  const currentVideo = videos[currentIndex];

  // Load YouTube Player API
  useEffect(() => {
    if (typeof window === 'undefined' || !currentVideo) return;

    // Load YouTube API if not already loaded
    if (!window.YT) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.body.appendChild(script);

      window.onYouTubeIframeAPIReady = () => {
        initializePlayer();
      };
    } else {
      initializePlayer();
    }
  }, [currentVideo?.youtube_id, currentKey]);

  const initializePlayer = () => {
    if (!window.YT || !window.YT.Player || !currentVideo) return;

    // Destroy old player if it exists
    if (player) {
      try {
        player.destroy();
      } catch (error) {
        console.log('Error destroying old player:', error);
      }
      setPlayer(null);
    }

    try {
      const newPlayer = new window.YT.Player(`youtube-player-${currentKey}`, {
        height: '100%',
        width: '100%',
        videoId: currentVideo.youtube_id,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          controls: 1,
          autoplay: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            setPlayer(event.target);
          },
          onError: (event: any) => {
            console.error('YouTube player error:', event.data);
          }
        },
      });
    } catch (error) {
      console.error('Error creating YouTube player:', error);
    }
  };

  const togglePlay = () => {
    if (player) {
      if (isPlaying) {
        player.pauseVideo();
        setIsPlaying(false);
      } else {
        player.playVideo();
        setIsPlaying(true);
      }
    }
  };

  const selectVideo = (index: number) => {
    onVideoChange(index);
    setIsPlaying(false);
    setCurrentKey(prev => prev + 1);
  };

  if (!currentVideo) {
    return (
      <div className="h-96 flex items-center justify-center bg-gray-100">
        <p className="text-gray-500">No videos available</p>
      </div>
    );
  }

  return (
    <div className="rounded-3xl p-8 shadow-forest" style={{backgroundColor: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(20px)'}}>
      {/* Main Video Player */}
      <div className="aspect-video rounded-2xl overflow-hidden mb-6 relative">
        <div
          id={`youtube-player-${currentKey}`}
          className="w-full h-full rounded-2xl"
        ></div>
      </div>
      
      {/* Video Info */}
      <div className="mb-6">
        <div className="mb-4">
          <h3 className="text-xl font-bold text-white mb-2">
            {currentVideo.title}
          </h3>
          {currentVideo.description && (
            <p className="text-white text-opacity-70 text-sm">
              {currentVideo.description}
            </p>
          )}
        </div>
        
        {/* Video Controls - Centered on mobile, right-aligned on desktop */}
        <div className="flex items-center justify-center space-x-4 sm:justify-end">
          <button
            onClick={() => {
              const newIndex = (currentIndex - 1 + videos.length) % videos.length;
              selectVideo(newIndex);
            }}
            className="p-3 rounded-full hover:scale-110 transition-transform"
            style={{backgroundColor: '#BC6A1B'}}
            disabled={videos.length <= 1}
          >
            <BackwardIcon className="w-6 h-6 text-white" />
          </button>
          
          <button
            onClick={togglePlay}
            className="p-4 rounded-full hover:scale-110 transition-transform"
            style={{backgroundColor: '#602718'}}
          >
            {isPlaying ? (
              <div className="w-8 h-8 flex items-center justify-center">
                <div className="w-2 h-6 bg-white rounded mr-1"></div>
                <div className="w-2 h-6 bg-white rounded"></div>
              </div>
            ) : (
              <PlayIcon className="w-8 h-8 text-white ml-1" />
            )}
          </button>
          
          <button
            onClick={() => {
              const newIndex = (currentIndex + 1) % videos.length;
              selectVideo(newIndex);
            }}
            className="p-3 rounded-full hover:scale-110 transition-transform"
            style={{backgroundColor: '#BC6A1B'}}
            disabled={videos.length <= 1}
          >
            <ForwardIcon className="w-6 h-6 text-white" />
          </button>
        </div>
      </div>
      
      {/* Video List */}
      {videos.length > 1 && (
        <div className="border-t border-white border-opacity-20 pt-6">
          <h4 className="text-lg font-semibold text-white mb-4">Assigned Videos ({videos.length})</h4>
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {videos.map((video: any, index: number) => (
              <button
                key={video.id}
                onClick={() => selectVideo(index)}
                className={`w-full flex items-center space-x-4 p-3 rounded-xl transition-all hover:bg-white hover:bg-opacity-10 ${
                  index === currentIndex ? 'ring-2 ring-orange-400 bg-orange-900 bg-opacity-30' : ''
                }`}
              >
                <div className="relative flex-shrink-0">
                  <img
                    src={video.thumbnail_url || `https://img.youtube.com/vi/${video.youtube_id}/mqdefault.jpg`}
                    alt={video.title}
                    className="w-20 h-12 object-cover rounded-lg"
                  />
                  {index === currentIndex && (
                    <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center rounded-lg">
                      <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{backgroundColor: '#BC6A1B'}}>
                        <PlayIcon className="w-3 h-3 text-white ml-0.5" />
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex-1 text-left">
                  <p className={`font-medium text-sm line-clamp-1 ${
                    index === currentIndex ? 'text-white' : 'text-white'
                  }`}>
                    {video.title}
                  </p>
                  {video.description && (
                    <p className={`text-xs line-clamp-1 ${
                      index === currentIndex ? 'text-white text-opacity-80' : 'text-white text-opacity-60'
                    }`}>
                      {video.description}
                    </p>
                  )}
                </div>
                <div className="text-xs text-white text-opacity-60">
                  {index + 1}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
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
              {/* Tab Navigation: one scrollable row on phones */}
              <div className="-mx-4 mb-6 px-4 sm:mx-0 sm:px-0">
                <div role="tablist" aria-label="Portal sections" className="no-scrollbar flex gap-1 overflow-x-auto">
                  {PORTAL_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className="portal-tab flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold sm:text-base"
                    >
                      <tab.icon className="h-5 w-5" aria-hidden="true" />
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab Content */}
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

              {activeTab === 'videos' && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="rounded-xl shadow-xl overflow-hidden"
                  style={{backgroundColor: '#66732C'}}
                >
                  {videos.length === 0 ? (
                    <div className="text-center py-12 p-8">
                      <PlayIcon className="h-16 w-16 text-white text-opacity-60 mx-auto mb-4" />
                      {isAdminMode && !selectedStudentId ? (
                        <>
                          <p className="text-white text-lg">Please select a student to view their videos.</p>
                          <p className="text-white text-opacity-80">Use the dropdown above to choose a student.</p>
                        </>
                      ) : (
                        <>
                          <p className="text-white text-lg">No videos assigned yet.</p>
                          <p className="text-white text-opacity-80">Check back later for new educational videos from your instructor.</p>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="relative p-8">
                      <VideoPlayer 
                        videos={videos}
                        currentIndex={currentVideoIndex}
                        onVideoChange={setCurrentVideoIndex}
                      />
                    </div>
                  )}
                </motion.div>
              )}

              {activeTab === 'schedule' && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="bg-white bg-opacity-90 backdrop-blur-sm rounded-xl shadow-xl p-8"
                >
                  <div className="flex items-center mb-6">
                    <CalendarDaysIcon className="h-8 w-8 text-green-700 mr-3" />
                    <h2 className="text-2xl font-bold text-gray-800">Practice Assignments</h2>
                  </div>

                  {isTeacherReadOnlyMode && (
                    <p className="mb-4 text-sm text-gray-600">Read-only mode: assignment completion cannot be changed here.</p>
                  )}

                  {assignments.length === 0 ? (
                    <div className="text-center py-12">
                      <CalendarDaysIcon className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600 text-lg">No assignments scheduled yet.</p>
                      <p className="text-gray-500">Your practice assignments will appear here.</p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {assignments.map((assignment, index) => (
                        <motion.div
                          key={assignment.id}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.1 }}
                          className={`border rounded-lg p-4 transition-all ${
                            assignment.completed
                              ? 'border-green-200 bg-green-50'
                              : 'border-gray-200 bg-white hover:shadow-md'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <button
                                onClick={() => toggleAssignmentComplete(assignment.id, assignment.completed)}
                                disabled={isTeacherReadOnlyMode}
                                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                                  assignment.completed
                                    ? 'border-green-500 bg-green-500'
                                    : 'border-gray-300 hover:border-green-400'
                                } ${isTeacherReadOnlyMode ? 'opacity-60 cursor-not-allowed' : ''}`}
                              >
                                {assignment.completed && (
                                  <CheckIcon className="h-4 w-4 text-white" />
                                )}
                              </button>
                              <div>
                                <h3 className={`font-semibold ${
                                  assignment.completed ? 'text-green-800' : 'text-gray-800'
                                }`}>
                                  {assignment.title}
                                </h3>
                                <p className={`text-sm whitespace-pre-wrap ${
                                  assignment.completed ? 'text-green-600' : 'text-gray-600'
                                }`}>
                                  {assignment.description}
                                </p>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </motion.div>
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

              {activeTab === 'tuner' && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="bg-white bg-opacity-90 backdrop-blur-sm rounded-xl shadow-xl p-4 sm:p-8"
                >
                  <div className="flex items-center mb-6">
                    <MusicalNoteIcon className="h-8 w-8 text-green-700 mr-3" />
                    <h2 className="text-2xl font-bold text-gray-800">Guitar Tuner</h2>
                  </div>

                  {!tunerSupported ? (
                    <div className="text-center py-12">
                      <MicrophoneIcon className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600 text-lg">Microphone access is not supported in this browser.</p>
                      <p className="text-gray-500">Please use a modern browser with HTTPS or localhost.</p>
                    </div>
                  ) : (
                    <div className="max-w-lg mx-auto">
                      {/* String Selection - NOW AT TOP */}
                      <div className="mb-6">
                        <p className="text-sm text-gray-600 mb-3 text-center">Select String</p>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            onClick={() => selectTunerString('AUTO')}
                            className={`px-3 sm:px-4 py-2 rounded-lg font-medium transition-all text-sm sm:text-base ${
                              tunerSelectedTarget === 'AUTO'
                                ? 'bg-green-600 text-white shadow-md'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            Auto
                          </button>
                          {GUITAR_STRINGS.map((string) => (
                            <button
                              key={string.name}
                              onClick={() => selectTunerString(string.name)}
                              className={`px-3 sm:px-4 py-2 rounded-lg font-medium transition-all text-sm sm:text-base ${
                                tunerSelectedTarget === string.name
                                  ? 'bg-green-600 text-white shadow-md'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              }`}
                            >
                              {string.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Controls - NOW AT TOP, Mobile Optimized */}
                      <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 mb-6">
                        {!tunerRunning ? (
                          <button
                            onClick={startTuner}
                            disabled={!tunerSupported}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-4 sm:px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <MicrophoneIcon className="h-5 w-5 mr-2" />
                            Start Tuning
                          </button>
                        ) : (
                          <button
                            onClick={stopTuner}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-4 sm:px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                          >
                            <StopIcon className="h-5 w-5 mr-2" />
                            Stop
                          </button>
                        )}
                        <button
                          onClick={playReferenceBeep}
                          disabled={tunerSelectedTarget === 'AUTO'}
                          className="w-full sm:w-auto inline-flex items-center justify-center px-4 sm:px-6 py-3 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <SpeakerWaveIcon className="h-5 w-5 mr-2" />
                          Reference Beep
                        </button>
                      </div>

                      {/* Status Display */}
                      <div className="text-center mb-4">
                        <p className={`text-lg font-medium ${
                          tunerIsInTune ? 'text-green-600' : 
                          tunerIsSettling ? 'text-amber-600' : 'text-gray-600'
                        }`}>
                          {tunerStatus}
                        </p>
                      </div>

                      {/* Tuning Meter */}
                      <div 
                        ref={tunerMeterRef}
                        className="relative h-24 bg-gray-100 rounded-xl mb-6 overflow-hidden"
                      >
                        {/* Scale markers */}
                        <div className="absolute inset-0 flex items-center justify-between px-4">
                          <span className="text-xs text-gray-400 font-mono">-50</span>
                          <span className="text-xs text-gray-400 font-mono">-25</span>
                          <span className="text-xs text-green-600 font-bold">0</span>
                          <span className="text-xs text-gray-400 font-mono">+25</span>
                          <span className="text-xs text-gray-400 font-mono">+50</span>
                        </div>

                        {/* Needle */}
                        <div 
                          className={`absolute top-1/2 left-1/2 w-1 h-16 -mt-8 rounded-full transition-all duration-75 ${
                            tunerIsInTune ? 'bg-green-500 shadow-lg shadow-green-500/50' : 
                            tunerIsSettling ? 'bg-amber-400' : 'bg-red-500'
                          }`}
                          style={{ 
                            transform: `translateX(calc(-50% + ${Math.max(-50, Math.min(50, tunerCents)) * 2}px))`,
                            opacity: tunerRunning ? Math.max(0.4, tunerConfidence) : 0.3
                          }}
                        />
                      </div>

                      {/* Frequency Display */}
                      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6 text-center">
                        <div className="bg-gray-50 rounded-lg p-3 sm:p-4">
                          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">String</p>
                          <p className="text-lg sm:text-2xl font-bold text-gray-800">
                            {tunerSelectedTarget === 'AUTO' ? 'Auto' : tunerSelectedTarget}
                          </p>
                        </div>
                        <div className="bg-gray-50 rounded-lg p-3 sm:p-4">
                          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Frequency</p>
                          <p className="text-lg sm:text-2xl font-bold text-gray-800">
                            {tunerFrequency ? tunerFrequency.toFixed(1) : '—'}
                            <span className="text-xs sm:text-sm font-normal text-gray-500"> Hz</span>
                          </p>
                        </div>
                        <div className="bg-gray-50 rounded-lg p-3 sm:p-4">
                          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Note</p>
                          <p className="text-lg sm:text-2xl font-bold text-gray-800">{tunerNote}</p>
                        </div>
                      </div>

                      {/* Cents Display */}
                      <div className="text-center mb-6">
                        <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Cents</p>
                        <p className={`text-3xl sm:text-4xl font-bold ${
                          tunerIsInTune ? 'text-green-600' : 
                          Math.abs(tunerCents) <= 10 ? 'text-amber-600' : 'text-red-600'
                        }`}>
                          {tunerCents > 0 ? '+' : ''}{tunerCents}
                        </p>
                      </div>

                      {/* Tips */}
                      <div className="p-4 bg-green-50 rounded-lg">
                        <p className="text-sm text-green-800">
                          <strong>Tips:</strong> Play a single string clearly near your device&apos;s microphone. 
                          Select a specific string for more accurate tuning, or use Auto mode for quick detection.
                          The green center zone indicates you&apos;re in tune (within ±5 cents).
                        </p>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {/* Practice Tab */}
              {activeTab === 'practice' && (
                <GuitarPractice userId={isAdminMode && selectedStudentId ? selectedStudentId : (user?.id || '')} />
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
