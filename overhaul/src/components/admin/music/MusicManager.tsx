'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  MusicalNoteIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { apiFetch } from '@/lib/apiFetch';
import { supabase } from '@/lib/supabase';
import { extractYouTubeId } from '@/lib/youtubeId';
import QueueList from './QueueList';

interface MusicVideo {
  id: number;
  youtube_id: string;
  title: string | null;
  author_name?: string | null;
  thumbnail_url?: string | null;
  display_order?: number | null;
}

interface MusicTrack {
  id: number;
  title: string;
  public_url: string;
  display_order?: number | null;
}

type Position = 'start' | 'end';
type Notice = { kind: 'ok' | 'error'; text: string } | null;

interface PendingSong {
  key: string;
  file: File;
  title: string;
  status: 'waiting' | 'uploading' | 'done' | 'error';
  error?: string;
}

const MAX_SONG_BYTES = 50 * 1024 * 1024;
const SONG_ACCEPT = 'audio/*,.mp3,.wav,.ogg,.aac,.m4a,.webm';

function titleFromFileName(name: string) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function thumb(id: string) {
  return `https://img.youtube.com/vi/${id}/mqdefault.jpg`;
}

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role="status"
      className={`mt-3 flex items-start gap-2 rounded-md px-3 py-2 text-sm ${notice.kind === 'ok' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}
    >
      {notice.kind === 'ok' ? <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" /> : <ExclamationCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />}
      <span className="whitespace-pre-line">{notice.text}</span>
    </p>
  );
}

function PositionChoice({ value, onChange, name }: { value: Position; onChange: (p: Position) => void; name: string }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700">
      <legend className="sr-only">Where to add</legend>
      {(['end', 'start'] as Position[]).map((p) => (
        <label key={p} className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="radio" name={name} checked={value === p} onChange={() => onChange(p)} className="h-4 w-4 accent-gray-900" />
          {p === 'end' ? 'Add to end of queue' : 'Add to start (plays first)'}
        </label>
      ))}
    </fieldset>
  );
}

/** Title that turns into a text box when you tap the pencil. */
function EditableTitle({ title, onSave, label }: { title: string; onSave: (title: string) => Promise<boolean>; label: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) setValue(title);
  }, [title, editing]);

  const save = async () => {
    const next = value.trim();
    if (!next || next === title) {
      setEditing(false);
      setValue(title);
      return;
    }
    setSaving(true);
    const ok = await onSave(next);
    setSaving(false);
    if (ok) setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input
          autoFocus
          value={value}
          maxLength={200}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setEditing(false);
              setValue(title);
            }
          }}
          aria-label={`New title for ${label}`}
          className="admin-input min-w-0 flex-1 !py-1 text-sm"
        />
        <button type="submit" disabled={saving} className="admin-btn admin-btn-primary admin-btn-sm">
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="truncate text-sm font-medium text-gray-900" title={title}>
        {title}
      </span>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Rename ${label}`}
        title="Rename"
        className="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
      >
        <PencilIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export default function MusicManager({ userEmail }: { userEmail: string }) {
  const q = `userEmail=${encodeURIComponent(userEmail)}`;

  // ---------- Videos ----------
  const [videos, setVideos] = useState<MusicVideo[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [links, setLinks] = useState('');
  const [videoPosition, setVideoPosition] = useState<Position>('end');
  const [addingVideos, setAddingVideos] = useState(false);
  const [videoNotice, setVideoNotice] = useState<Notice>(null);

  const loadVideos = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/admin/music-videos?${q}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) setVideos(json.data || []);
      else setVideoNotice({ kind: 'error', text: json.error || 'Could not load the videos.' });
    } catch {
      setVideoNotice({ kind: 'error', text: 'Could not load the videos.' });
    } finally {
      setVideosLoading(false);
    }
  }, [q]);

  const parsedLinks = useMemo(() => {
    const queued = new Set(videos.map((v) => v.youtube_id));
    const seen = new Set<string>();
    // One link per line; a line holding several links (pasted with spaces) is split too.
    return links
      .split(/\n+/)
      .flatMap((line) => ((line.match(/https?:\/\//g) || []).length > 1 ? line.split(/[\s,]+/) : [line]))
      .map((s) => s.trim())
      .filter(Boolean)
      .map((raw) => {
        const id = extractYouTubeId(raw);
        let problem: string | null = null;
        if (!id) problem = 'Not a YouTube link';
        else if (queued.has(id)) problem = 'Already in the queue';
        else if (seen.has(id)) problem = 'Listed twice';
        if (id) seen.add(id);
        return { raw, id, problem };
      });
  }, [links, videos]);
  const readyLinks = parsedLinks.filter((l) => !l.problem);

  const addVideos = async () => {
    if (readyLinks.length === 0) return;
    setAddingVideos(true);
    setVideoNotice(null);
    try {
      const res = await apiFetch(`/api/admin/music-videos?${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, youtubeUrls: readyLinks.map((l) => l.raw), position: videoPosition }),
      });
      const json = await res.json().catch(() => ({}));
      const added: MusicVideo[] = json.added || [];
      const skipped: { input: string; reason: string }[] = json.skipped || [];
      if (added.length > 0) {
        const lines = [`Added ${added.length} video${added.length === 1 ? '' : 's'} to the ${videoPosition === 'start' ? 'start' : 'end'} of the queue.`];
        skipped.forEach((s) => lines.push(`Skipped ${s.input}: ${s.reason}`));
        setVideoNotice({ kind: 'ok', text: lines.join('\n') });
        setLinks('');
      } else {
        setVideoNotice({ kind: 'error', text: json.error || skipped.map((s) => `${s.input}: ${s.reason}`).join('\n') || 'Nothing was added.' });
      }
      await loadVideos();
    } catch {
      setVideoNotice({ kind: 'error', text: 'Could not add the videos. Check your connection and try again.' });
    } finally {
      setAddingVideos(false);
    }
  };

  const reorderVideos = async (next: MusicVideo[]) => {
    const previous = videos;
    setVideos(next);
    try {
      const res = await apiFetch(`/api/admin/music-videos?${q}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, orderedVideoIds: next.map((v) => v.id) }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setVideos(previous);
      setVideoNotice({ kind: 'error', text: 'Could not save the new order. Please try again.' });
    }
  };

  const renameVideo = async (video: MusicVideo, title: string) => {
    try {
      const res = await apiFetch(`/api/admin/music-videos?${q}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, videoId: video.id, title }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error);
      setVideos((list) => list.map((v) => (v.id === video.id ? { ...v, title } : v)));
      return true;
    } catch (e) {
      setVideoNotice({ kind: 'error', text: (e as Error).message || 'Could not rename the video.' });
      return false;
    }
  };

  const removeVideo = async (video: MusicVideo) => {
    if (!window.confirm(`Remove "${video.title || video.youtube_id}" from the music page?`)) return;
    try {
      const res = await apiFetch(`/api/admin/music-videos?${q}&videoId=${encodeURIComponent(video.id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setVideos((list) => list.filter((v) => v.id !== video.id));
    } catch {
      setVideoNotice({ kind: 'error', text: 'Could not remove the video.' });
    }
  };

  // ---------- Songs ----------
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [tracksLoading, setTracksLoading] = useState(true);
  const [pending, setPending] = useState<PendingSong[]>([]);
  const [songPosition, setSongPosition] = useState<Position>('end');
  const [uploading, setUploading] = useState(false);
  const [songNotice, setSongNotice] = useState<Notice>(null);
  const [dragOver, setDragOver] = useState(false);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadTracks = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/admin/music-audio?${q}`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) setTracks(json.data || []);
      else setSongNotice({ kind: 'error', text: json.error || 'Could not load the songs.' });
    } catch {
      setSongNotice({ kind: 'error', text: 'Could not load the songs.' });
    } finally {
      setTracksLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void loadVideos();
    void loadTracks();
  }, [loadVideos, loadTracks]);

  useEffect(() => () => audioRef.current?.pause(), []);

  const addFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    const rejected: string[] = [];
    const accepted: PendingSong[] = [];
    list.forEach((file) => {
      const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|ogg|aac|m4a|webm)$/i.test(file.name);
      if (!isAudio) rejected.push(`${file.name}: not an audio file`);
      else if (file.size > MAX_SONG_BYTES) rejected.push(`${file.name}: over 50 MB`);
      else accepted.push({ key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, file, title: titleFromFileName(file.name), status: 'waiting' });
    });
    setPending((p) => [...p.filter((s) => s.status !== 'done'), ...accepted]);
    setSongNotice(rejected.length ? { kind: 'error', text: rejected.join('\n') } : null);
  };

  const uploadOne = async (song: PendingSong) => {
    const fileType = song.file.type || 'audio/mpeg';
    const startRes = await apiFetch(`/api/admin/music-audio?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', fileName: song.file.name, fileType, fileSize: song.file.size }),
    });
    const start = await startRes.json().catch(() => ({}));
    if (!startRes.ok) throw new Error(start.error || 'Could not start the upload');

    const { error } = await supabase.storage.from('music-audio').uploadToSignedUrl(start.path, start.token, song.file, { contentType: fileType });
    if (error) throw new Error(`Upload failed: ${error.message}`);

    const finishRes = await apiFetch(`/api/admin/music-audio?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'finish',
        path: start.path,
        title: song.title.trim() || titleFromFileName(song.file.name),
        fileSize: song.file.size,
        fileType,
        position: songPosition,
      }),
    });
    const finish = await finishRes.json().catch(() => ({}));
    if (!finishRes.ok) throw new Error(finish.error || 'Could not save the song');
  };

  const uploadAll = async () => {
    // "Start" means the batch plays first, in the order listed, so upload it in reverse.
    const queue = pending.filter((s) => s.status === 'waiting' || s.status === 'error');
    if (queue.length === 0) return;
    const ordered = songPosition === 'start' ? [...queue].reverse() : queue;
    setUploading(true);
    setSongNotice(null);
    let done = 0;
    for (const song of ordered) {
      setPending((p) => p.map((s) => (s.key === song.key ? { ...s, status: 'uploading', error: undefined } : s)));
      try {
        await uploadOne(song);
        done += 1;
        setPending((p) => p.map((s) => (s.key === song.key ? { ...s, status: 'done' } : s)));
      } catch (e) {
        setPending((p) => p.map((s) => (s.key === song.key ? { ...s, status: 'error', error: (e as Error).message } : s)));
      }
    }
    setUploading(false);
    const failed = ordered.length - done;
    setSongNotice(
      failed === 0
        ? { kind: 'ok', text: `Uploaded ${done} song${done === 1 ? '' : 's'}.` }
        : { kind: 'error', text: `Uploaded ${done} of ${ordered.length}. ${failed} failed. Fix the problem and press Upload again to retry.` }
    );
    if (failed === 0) setPending([]);
    await loadTracks();
  };

  const reorderTracks = async (next: MusicTrack[]) => {
    const previous = tracks;
    setTracks(next);
    try {
      const res = await apiFetch(`/api/admin/music-audio?${q}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, orderedAudioIds: next.map((t) => t.id) }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setTracks(previous);
      setSongNotice({ kind: 'error', text: 'Could not save the new order. Please try again.' });
    }
  };

  const renameTrack = async (track: MusicTrack, title: string) => {
    try {
      const res = await apiFetch(`/api/admin/music-audio?${q}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail, trackId: track.id, title }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error);
      setTracks((list) => list.map((t) => (t.id === track.id ? { ...t, title } : t)));
      return true;
    } catch (e) {
      setSongNotice({ kind: 'error', text: (e as Error).message || 'Could not rename the song.' });
      return false;
    }
  };

  const removeTrack = async (track: MusicTrack) => {
    if (!window.confirm(`Delete "${track.title}"? The file is removed too.`)) return;
    try {
      const res = await apiFetch(`/api/admin/music-audio?${q}&trackId=${encodeURIComponent(track.id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      if (playingId === track.id) {
        audioRef.current?.pause();
        setPlayingId(null);
      }
      setTracks((list) => list.filter((t) => t.id !== track.id));
    } catch {
      setSongNotice({ kind: 'error', text: 'Could not delete the song.' });
    }
  };

  const togglePlay = (track: MusicTrack) => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.addEventListener('ended', () => setPlayingId(null));
    }
    const audio = audioRef.current;
    if (playingId === track.id) {
      audio.pause();
      setPlayingId(null);
      return;
    }
    audio.src = track.public_url;
    audio.play().then(
      () => setPlayingId(track.id),
      () => setSongNotice({ kind: 'error', text: `Could not play "${track.title}".` })
    );
  };

  const waitingCount = pending.filter((s) => s.status === 'waiting' || s.status === 'error').length;

  return (
    <div className="space-y-8">
      <div className="admin-section-header">
        <h2 className="admin-section-title">Music</h2>
      </div>
      <p className="-mt-4 text-sm text-gray-600">
        This is what visitors see on the Music page. Videos play in this order, one after another. Drag the
        <span aria-hidden> ☰ </span>handle or use the arrows to change the order; changes go live right away.
      </p>

      {/* ---------------- Videos ---------------- */}
      <section aria-labelledby="music-videos-heading" className="space-y-4">
        <div className="admin-card">
          <h3 id="music-videos-heading" className="admin-card-title">
            Add performance videos
          </h3>
          <label htmlFor="youtube-links" className="mb-1 block text-sm text-gray-700">
            Paste YouTube links, one per line. Any link works: the address bar, a Share link or a Shorts link.
          </label>
          <textarea
            id="youtube-links"
            value={links}
            onChange={(e) => setLinks(e.target.value)}
            rows={3}
            placeholder={'https://youtu.be/…\nhttps://www.youtube.com/watch?v=…'}
            className="admin-input w-full font-mono text-sm"
          />

          {parsedLinks.length > 0 && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Links to add">
              {parsedLinks.map((link, i) => (
                <li key={`${link.raw}-${i}`} className={`flex min-w-0 items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${link.problem ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-gray-50'}`}>
                  {link.id && !link.problem ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb(link.id)} alt="" className="h-9 w-16 shrink-0 rounded object-cover" />
                  ) : (
                    <ExclamationCircleIcon className="h-5 w-5 shrink-0 text-red-500" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-gray-700" title={link.raw}>
                    {link.raw}
                  </span>
                  {link.problem ? <span className="shrink-0 text-xs font-medium text-red-700">{link.problem}</span> : <span className="shrink-0 text-xs text-gray-500">Ready</span>}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <PositionChoice value={videoPosition} onChange={setVideoPosition} name="video-position" />
            <button type="button" onClick={addVideos} disabled={readyLinks.length === 0 || addingVideos} className="admin-btn admin-btn-primary">
              {addingVideos ? 'Adding…' : readyLinks.length > 1 ? `Add ${readyLinks.length} videos` : 'Add video'}
            </button>
          </div>
          <NoticeLine notice={videoNotice} />
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-base font-semibold text-gray-900">Video queue</h3>
            <span className="text-sm text-gray-500">{videos.length} video{videos.length === 1 ? '' : 's'}</span>
          </div>
          {videosLoading ? (
            <p className="admin-empty">Loading videos…</p>
          ) : videos.length === 0 ? (
            <p className="admin-empty">No videos yet. Paste a YouTube link above to add the first one.</p>
          ) : (
            <QueueList
              items={videos}
              getKey={(v) => v.id}
              getLabel={(v) => v.title || v.youtube_id}
              onReorder={reorderVideos}
              renderRow={(video, index) => (
                <div className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={video.thumbnail_url || thumb(video.youtube_id)} alt="" className="hidden h-12 w-20 shrink-0 rounded object-cover sm:block" />
                  <div className="min-w-0 flex-1">
                    <EditableTitle title={video.title || video.youtube_id} label={video.title || video.youtube_id} onSave={(t) => renameVideo(video, t)} />
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      {index === 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">Plays first</span>}
                      <a
                        href={`https://www.youtube.com/watch?v=${video.youtube_id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 hover:text-gray-800 hover:underline"
                      >
                        YouTube <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeVideo(video)}
                    aria-label={`Remove ${video.title || video.youtube_id}`}
                    title="Remove"
                    className="admin-icon-btn admin-icon-btn-danger shrink-0"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              )}
            />
          )}
        </div>
      </section>

      {/* ---------------- Songs ---------------- */}
      <section aria-labelledby="music-songs-heading" className="space-y-4">
        <div className="admin-card">
          <h3 id="music-songs-heading" className="admin-card-title">
            Upload songs
          </h3>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${dragOver ? 'border-amber-500 bg-amber-50' : 'border-gray-300 bg-gray-50'}`}
          >
            <MusicalNoteIcon className="h-8 w-8 text-gray-400" />
            <p className="text-sm text-gray-700">
              <span className="hidden sm:inline">Drop audio files here, or </span>
              <button type="button" onClick={() => fileInput.current?.click()} className="font-semibold text-gray-900 underline underline-offset-2">
                choose files
              </button>
            </p>
            <p className="text-xs text-gray-500">MP3, WAV, M4A, OGG or AAC · up to 50 MB each · pick several at once</p>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={SONG_ACCEPT}
              className="sr-only"
              aria-label="Choose song files"
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {pending.length > 0 && (
            <ul className="mt-3 space-y-2" aria-label="Songs to upload">
              {pending.map((song) => (
                <li key={song.key} className="flex flex-wrap items-center gap-2 rounded-md border border-gray-200 bg-white px-2 py-2 sm:flex-nowrap">
                  <input
                    value={song.title}
                    onChange={(e) => setPending((p) => p.map((s) => (s.key === song.key ? { ...s, title: e.target.value } : s)))}
                    disabled={song.status === 'uploading' || song.status === 'done'}
                    aria-label={`Title for ${song.file.name}`}
                    maxLength={200}
                    className="admin-input min-w-0 flex-1 basis-full !py-1 text-sm sm:basis-auto"
                  />
                  <span className="text-xs text-gray-500">{formatSize(song.file.size)}</span>
                  <span
                    className={`text-xs font-medium ${song.status === 'done' ? 'text-green-700' : song.status === 'error' ? 'text-red-700' : song.status === 'uploading' ? 'text-amber-700' : 'text-gray-500'}`}
                    title={song.error}
                  >
                    {song.status === 'waiting' ? 'Ready' : song.status === 'uploading' ? 'Uploading…' : song.status === 'done' ? 'Uploaded' : song.error || 'Failed'}
                  </span>
                  {(song.status === 'waiting' || song.status === 'error') && !uploading && (
                    <button
                      type="button"
                      onClick={() => setPending((p) => p.filter((s) => s.key !== song.key))}
                      aria-label={`Don't upload ${song.file.name}`}
                      className="ml-auto rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 sm:ml-0"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <PositionChoice value={songPosition} onChange={setSongPosition} name="song-position" />
            <button type="button" onClick={uploadAll} disabled={waitingCount === 0 || uploading} className="admin-btn admin-btn-primary">
              {uploading ? 'Uploading…' : waitingCount > 1 ? `Upload ${waitingCount} songs` : 'Upload song'}
            </button>
          </div>
          <NoticeLine notice={songNotice} />
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-base font-semibold text-gray-900">Song list</h3>
            <span className="text-sm text-gray-500">{tracks.length} song{tracks.length === 1 ? '' : 's'}</span>
          </div>
          {tracksLoading ? (
            <p className="admin-empty">Loading songs…</p>
          ) : tracks.length === 0 ? (
            <p className="admin-empty">No songs yet. Upload one above.</p>
          ) : (
            <QueueList
              items={tracks}
              getKey={(t) => t.id}
              getLabel={(t) => t.title}
              onReorder={reorderTracks}
              renderRow={(track) => (
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePlay(track)}
                    aria-label={playingId === track.id ? `Pause ${track.title}` : `Play ${track.title}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white hover:bg-gray-700"
                  >
                    {playingId === track.id ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4 translate-x-px" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <EditableTitle title={track.title} label={track.title} onSave={(t) => renameTrack(track, t)} />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTrack(track)}
                    aria-label={`Delete ${track.title}`}
                    title="Delete"
                    className="admin-icon-btn admin-icon-btn-danger shrink-0"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              )}
            />
          )}
        </div>
      </section>
    </div>
  );
}
