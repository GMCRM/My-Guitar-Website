'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUturnLeftIcon, ArrowUturnRightIcon, SparklesIcon } from '@heroicons/react/24/outline';
import {
  canvasToFile,
  decodePhoto,
  isPhotoFile,
  renderPhoto,
  uploadMaterial,
  type PhotoAdjustments,
} from '@/lib/materialUpload';

interface Props {
  studentId: string;
  onUploaded: () => void;
}

interface Status {
  name: string;
  state: 'working' | 'done' | 'error';
  message?: string;
}

/**
 * Uploads PDFs and photos for a student. Photos (iPhone HEIC included) get a
 * quick fix-up step first: rotate, and an optional scan look that whitens the
 * paper and darkens the ink. Files go straight to storage, so size isn't
 * limited by the site's server.
 */
export default function MaterialUploader({ studentId, onUploaded }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<File[]>([]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const busy = statuses.some((s) => s.state === 'working');

  const setStatus = (name: string, state: Status['state'], message?: string) =>
    setStatuses((previous) => {
      const others = previous.filter((s) => s.name !== name);
      return [...others, { name, state, message }];
    });

  const uploadOne = async (file: File, displayName: string) => {
    setStatus(displayName, 'working');
    try {
      await uploadMaterial(file, studentId, displayName);
      setStatus(displayName, 'done');
      onUploaded();
    } catch (error) {
      setStatus(displayName, 'error', error instanceof Error ? error.message : 'Upload failed');
    }
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const photos: File[] = [];
    for (const file of Array.from(files)) {
      if (isPhotoFile(file)) photos.push(file);
      else await uploadOne(file, file.name);
    }
    setQueue((q) => [...q, ...photos]);
    if (input.current) input.current.value = '';
  };

  const finishPhoto = async (file: File | null, displayName?: string) => {
    setQueue((q) => q.slice(1));
    if (file && displayName) await uploadOne(file, displayName);
  };

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700" htmlFor="material-upload">
        Upload PDFs or photos
      </label>
      <input
        id="material-upload"
        ref={input}
        type="file"
        multiple
        accept="application/pdf,.pdf,image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,.heic,.heif"
        onChange={(e) => onFiles(e.target.files)}
        disabled={!studentId}
        className="w-full admin-input"
      />
      <p className="mt-1 text-xs text-gray-500">
        Photos from your phone are fine, including iPhone HEIC. You can rotate them and clean them up before uploading.
      </p>

      {statuses.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm" aria-live="polite">
          {statuses.map((s) => (
            <li
              key={s.name}
              className={
                s.state === 'error' ? 'text-red-700' : s.state === 'done' ? 'text-green-700' : 'text-gray-600'
              }
            >
              {s.state === 'working' ? 'Uploading' : s.state === 'done' ? 'Uploaded' : "Couldn't upload"} {s.name}
              {s.message ? `: ${s.message}` : ''}
            </li>
          ))}
          {!busy && (
            <li>
              <button type="button" className="text-xs text-gray-500 underline" onClick={() => setStatuses([])}>
                Clear
              </button>
            </li>
          )}
        </ul>
      )}

      {queue[0] && <PhotoFixer key={`${queue[0].name}-${queue.length}`} file={queue[0]} remaining={queue.length - 1} onDone={finishPhoto} />}
    </div>
  );
}

function PhotoFixer({
  file,
  remaining,
  onDone,
}: {
  file: File;
  remaining: number;
  onDone: (file: File | null, displayName?: string) => void;
}) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adjust, setAdjust] = useState<PhotoAdjustments>({ quarterTurns: 0, scan: false });
  const [name, setName] = useState(file.name.replace(/\.[^.]+$/, ''));
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    decodePhoto(file)
      .then((b) => !cancelled && setBitmap(b))
      .catch(() => !cancelled && setError("This photo couldn't be read. Try exporting it as a JPEG."));
    return () => {
      cancelled = true;
    };
  }, [file]);

  // A small preview so rotating and scanning feel instant.
  useEffect(() => {
    if (!bitmap) return;
    const canvas = renderPhoto(bitmap, adjust, 1100);
    setPreview(canvas.toDataURL('image/jpeg', 0.8));
  }, [bitmap, adjust]);

  const save = async () => {
    if (!bitmap) return;
    setSaving(true);
    try {
      const output = await canvasToFile(renderPhoto(bitmap, adjust), file.name);
      onDone(output, `${name.trim() || 'Photo'}.jpg`);
    } catch {
      setError("This photo couldn't be saved. Try a smaller photo.");
      setSaving(false);
    }
  };

  const tool = 'flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Prepare photo">
      <div className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="border-b px-5 py-3">
          <h3 className="text-lg font-semibold text-gray-900">Prepare photo</h3>
          {remaining > 0 && <p className="text-xs text-gray-500">{remaining} more after this one</p>}
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-gray-100 p-4">
          {error ? (
            <p className="text-center text-red-700">{error}</p>
          ) : preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Preview" className="max-h-[55vh] w-auto rounded shadow" />
          ) : (
            <p className="text-gray-500">Reading photo…</p>
          )}
        </div>

        <div className="space-y-3 border-t px-5 py-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={tool} onClick={() => setAdjust((a) => ({ ...a, quarterTurns: a.quarterTurns + 3 }))} disabled={!bitmap}>
              <ArrowUturnLeftIcon className="h-4 w-4" /> Rotate left
            </button>
            <button type="button" className={tool} onClick={() => setAdjust((a) => ({ ...a, quarterTurns: a.quarterTurns + 1 }))} disabled={!bitmap}>
              <ArrowUturnRightIcon className="h-4 w-4" /> Rotate right
            </button>
            <button
              type="button"
              className={`${tool} ${adjust.scan ? 'border-green-700 bg-green-50 text-green-900' : ''}`}
              aria-pressed={adjust.scan}
              onClick={() => setAdjust((a) => ({ ...a, scan: !a.scan }))}
              disabled={!bitmap}
            >
              <SparklesIcon className="h-4 w-4" /> Scan look {adjust.scan ? 'on' : 'off'}
            </button>
          </div>

          <label className="block text-sm text-gray-700">
            Name students will see
            <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full admin-input" />
          </label>

          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-lg px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100" onClick={() => onDone(null)}>
              Skip
            </button>
            <button
              type="button"
              className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
              onClick={save}
              disabled={!bitmap || saving}
            >
              {saving ? 'Preparing…' : 'Upload'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
