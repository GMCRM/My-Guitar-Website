'use client';

import { apiFetch } from '@/lib/apiFetch';
import React, { useState, useEffect, useCallback, useRef } from 'react';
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
    <div>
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
                <section className="portal-hero rounded-3xl p-4 sm:p-6" aria-label="Videos">
                  {videos.length === 0 ? (
                    <div className="py-10 text-center">
                      <PlayIcon className="mx-auto mb-3 h-12 w-12 portal-hero-muted" aria-hidden="true" />
                      <p>No videos yet.</p>
                      <p className="mt-1 text-sm portal-hero-muted">Lesson videos from your teacher will show up here.</p>
                    </div>
                  ) : (
                    <VideoPlayer videos={videos} currentIndex={currentVideoIndex} onVideoChange={setCurrentVideoIndex} />
                  )}
                </section>
              )}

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

              {activeTab === 'tuner' && (
                <section className="portal-card rounded-3xl p-5 sm:p-8" aria-labelledby="tuner-heading">
                  <h2 id="tuner-heading" className="text-xl font-semibold portal-ink">Tuner</h2>

                  {!tunerSupported ? (
                    <div className="py-10 text-center">
                      <MicrophoneIcon className="mx-auto mb-3 h-12 w-12 portal-muted" aria-hidden="true" />
                      <p className="portal-ink">This browser can&apos;t use the microphone.</p>
                      <p className="mt-1 text-sm portal-muted">Try Safari or Chrome on an up-to-date phone.</p>
                    </div>
                  ) : (
                    <div className="mx-auto mt-5 max-w-lg">
                      {/* Readout first: big enough to read with the phone on a stand */}
                      <div
                        className={`rounded-3xl p-5 text-center text-white transition-colors duration-300 ${
                          tunerIsInTune ? 'bg-[#3f5a26]' : 'bg-[var(--portal-deep)]'
                        }`}
                        aria-live="polite"
                      >
                        <p className="text-sm text-[#d9e4c8]">
                          {tunerSelectedTarget === 'AUTO' ? 'Auto' : `String ${tunerSelectedTarget}`}
                          {tunerFrequency ? ` · ${tunerFrequency.toFixed(1)} Hz` : ''}
                        </p>
                        <p className="mt-1 text-6xl font-bold tabular-nums sm:text-7xl">{tunerNote}</p>
                        <p className="mt-2 text-lg font-semibold">
                          {!tunerRunning
                            ? 'Tap Start, then play one string'
                            : tunerIsInTune
                            ? 'In tune'
                            : tunerFrequency
                            ? tunerCents < 0
                              ? `Flat by ${Math.abs(tunerCents)} cents: tighten`
                              : `Sharp by ${tunerCents} cents: loosen`
                            : tunerStatus}
                        </p>

                        <div ref={tunerMeterRef} className="relative mt-5 h-14" aria-hidden="true">
                          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/15" />
                          <div className="absolute left-1/2 top-1/2 h-10 w-[10%] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-[#87aa6a]/35" />
                          <div className="absolute inset-x-0 bottom-0 flex justify-between text-xs text-white/70">
                            <span>flat</span>
                            <span>sharp</span>
                          </div>
                          <div
                            className={`absolute top-1 h-10 w-1.5 -translate-x-1/2 rounded-full transition-[left] duration-100 ${
                              tunerIsInTune ? 'bg-[#b9dc8f]' : tunerIsSettling ? 'bg-amber-300' : 'bg-[#f2b794]'
                            }`}
                            style={{
                              // ±50 cents spans the full width; the green band is ±5 cents.
                              left: `${50 + Math.max(-50, Math.min(50, tunerCents))}%`,
                              opacity: tunerRunning ? Math.max(0.4, tunerConfidence) : 0.3,
                            }}
                          />
                        </div>
                      </div>

                      <div className="mt-5 flex gap-3">
                        {!tunerRunning ? (
                          <button
                            type="button"
                            onClick={startTuner}
                            className="portal-button inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold"
                          >
                            <MicrophoneIcon className="h-5 w-5" aria-hidden="true" />
                            Start
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={stopTuner}
                            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#8a2f1d] px-5 text-base font-semibold text-white"
                          >
                            <StopIcon className="h-5 w-5" aria-hidden="true" />
                            Stop
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={playReferenceBeep}
                          disabled={tunerSelectedTarget === 'AUTO'}
                          className="portal-icon-button inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-base font-semibold disabled:opacity-40"
                          title={tunerSelectedTarget === 'AUTO' ? 'Pick a string to hear its note' : undefined}
                        >
                          <SpeakerWaveIcon className="h-5 w-5" aria-hidden="true" />
                          Hear note
                        </button>
                      </div>

                      <fieldset className="mt-5">
                        <legend className="mb-2 text-sm portal-muted">String</legend>
                        <div className="grid grid-cols-7 gap-1.5">
                          {[{ name: 'AUTO', label: 'Auto' }, ...GUITAR_STRINGS.map((s) => ({ name: s.name, label: s.name }))].map((option) => (
                            <button
                              key={option.name}
                              type="button"
                              onClick={() => selectTunerString(option.name)}
                              aria-pressed={tunerSelectedTarget === option.name}
                              className={`min-h-12 rounded-xl text-sm font-semibold ${
                                tunerSelectedTarget === option.name ? 'portal-button' : 'portal-icon-button'
                              }`}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </fieldset>

                      <p className="mt-5 text-sm portal-muted">
                        Hold the phone near the guitar and play one string at a time. Picking a string is more accurate than Auto.
                      </p>
                    </div>
                  )}
                </section>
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
