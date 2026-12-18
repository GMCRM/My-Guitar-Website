'use client';

import '@/app/admin/admin.css';
import { useState } from 'react';
import { ChevronDownIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline';
import { apiFetch } from '@/lib/apiFetch';
import { extractYouTubeId } from '@/lib/youtubeId';
import MaterialUploader from '@/components/admin/MaterialUploader';
import StudentPracticeAssignment from '@/components/admin/StudentPracticeAssignment';

/**
 * Teacher-only panels shown in the portal's admin preview, so content can be
 * added for the student being previewed without going back to the admin page.
 */

interface Common {
  studentId: string;
  studentName: string;
  userEmail: string;
  /** Reload the preview after a change. */
  onChanged: () => void;
}

/** A collapsible card in the admin style, marked as visible only to the teacher. */
function ToolCard({ label, children, defaultOpen = false }: { label: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div
      className="admin-shell mb-5 overflow-hidden rounded-2xl border-2 border-dashed border-[var(--admin-border-strong)]"
      style={{ minHeight: 0, background: 'var(--admin-subtle)' }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left"
      >
        <PencilSquareIcon className="h-5 w-5 shrink-0 text-[var(--admin-brand)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-[var(--admin-ink)]">{label}</span>
          <span className="block text-xs text-[var(--admin-muted)]">Teacher tools · the student doesn&apos;t see this box</span>
        </span>
        <ChevronDownIcon className={`h-5 w-5 shrink-0 text-[var(--admin-muted)] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <div className="border-t border-[var(--admin-border)] bg-white px-4 py-4">{children}</div>}
    </div>
  );
}

function Message({ text, error }: { text: string; error?: boolean }) {
  if (!text) return null;
  return (
    <p role="status" className={`mt-2 text-sm ${error ? 'text-[var(--admin-danger)]' : 'text-[var(--admin-brand)]'}`}>
      {text}
    </p>
  );
}

/** A short list of what's already there, each with a delete button. */
function ManageList<T extends { id: string | number }>({
  heading,
  items,
  label,
  onDelete,
}: {
  heading: string;
  items: T[];
  label: (item: T) => string;
  onDelete: (item: T) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | number | null>(null);
  if (items.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">{heading}</p>
      <ul className="divide-y divide-[var(--admin-border)] rounded-lg border border-[var(--admin-border)]">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-2 px-3 py-1.5">
            <span className="min-w-0 flex-1 truncate text-sm text-[var(--admin-ink)]">{label(item)}</span>
            <button
              type="button"
              disabled={busy === item.id}
              onClick={async () => {
                if (!window.confirm(`Remove "${label(item)}" for this student?`)) return;
                setBusy(item.id);
                await onDelete(item);
                setBusy(null);
              }}
              aria-label={`Remove ${label(item)}`}
              className="admin-icon-btn admin-icon-btn-danger"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function send(url: string, init: RequestInit) {
  const res = await apiFetch(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || 'Something went wrong');
  return json;
}

// ---------------- Materials ----------------

export function MaterialTools({ studentId, studentName, userEmail, onChanged, materials }: Common & { materials: { id: string; file_name: string }[] }) {
  const [error, setError] = useState('');
  return (
    <ToolCard label={`Add materials for ${studentName}`}>
      <p className="mb-3 text-sm text-[var(--admin-muted)]">PDFs and photos of chord charts, tabs or sheet music.</p>
      <MaterialUploader studentId={studentId} onUploaded={onChanged} />
      <ManageList
        heading={`${studentName}'s materials`}
        items={materials}
        label={(m) => m.file_name}
        onDelete={async (m) => {
          setError('');
          try {
            await send(`/api/admin/materials/${m.id}?userEmail=${encodeURIComponent(userEmail)}`, { method: 'DELETE' });
            onChanged();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
      <Message text={error} error />
    </ToolCard>
  );
}

// ---------------- Assignments ----------------

interface Assignment {
  id: string;
  title: string;
  description?: string | null;
  day?: string;
  completed?: boolean;
}

export function AssignmentTools({ studentId, studentName, userEmail, onChanged, assignments }: Common & { assignments: Assignment[] }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<Assignment | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', error: false });
  const q = `userEmail=${encodeURIComponent(userEmail)}`;

  const reset = () => {
    setTitle('');
    setDescription('');
    setEditing(null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setMessage({ text: '', error: false });
    try {
      if (editing) {
        await send(`/api/admin/assignments?${q}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assignmentId: editing.id,
            day: editing.day || 'monday',
            title: title.trim(),
            description: description.trim(),
            completed: Boolean(editing.completed),
          }),
        });
        setMessage({ text: 'Assignment updated.', error: false });
      } else {
        await send(`/api/admin/assignments?${q}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ student_id: studentId, day: 'monday', title: title.trim(), description: description.trim() }),
        });
        setMessage({ text: `Added "${title.trim()}".`, error: false });
      }
      reset();
      onChanged();
    } catch (err) {
      setMessage({ text: (err as Error).message, error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ToolCard label={`Add an assignment for ${studentName}`}>
      <form onSubmit={save} className="space-y-2">
        {editing && <p className="text-sm font-medium text-[var(--admin-attention)]">Editing: {editing.title}</p>}
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What to work on, e.g. G to C change, 60 bpm"
          aria-label="Assignment title"
          className="admin-input w-full"
          maxLength={200}
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Notes (optional)"
          aria-label="Assignment notes"
          rows={3}
          className="admin-input w-full"
        />
        <div className="flex gap-2">
          <button type="submit" disabled={saving || !title.trim()} className="admin-btn admin-btn-primary flex-1">
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Add assignment'}
          </button>
          {editing && (
            <button type="button" onClick={reset} className="admin-btn admin-btn-secondary">
              Cancel
            </button>
          )}
        </div>
      </form>
      <Message text={message.text} error={message.error} />
      {assignments.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">{studentName}&apos;s assignments</p>
          <ul className="divide-y divide-[var(--admin-border)] rounded-lg border border-[var(--admin-border)]">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-center gap-1 px-3 py-1.5">
                <span className={`min-w-0 flex-1 truncate text-sm ${a.completed ? 'text-[var(--admin-muted)] line-through' : 'text-[var(--admin-ink)]'}`}>{a.title}</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(a);
                    setTitle(a.title);
                    setDescription(a.description || '');
                  }}
                  aria-label={`Edit ${a.title}`}
                  className="admin-icon-btn"
                >
                  <PencilSquareIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Delete "${a.title}"?`)) return;
                    try {
                      await send(`/api/admin/assignments/${a.id}?${q}`, { method: 'DELETE' });
                      if (editing?.id === a.id) reset();
                      onChanged();
                    } catch (err) {
                      setMessage({ text: (err as Error).message, error: true });
                    }
                  }}
                  aria-label={`Delete ${a.title}`}
                  className="admin-icon-btn admin-icon-btn-danger"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ToolCard>
  );
}

// ---------------- Videos ----------------

interface StudentVideo {
  id: string;
  title?: string | null;
  youtube_id: string;
}

export function VideoTools({ studentId, studentName, userEmail, onChanged, videos }: Common & { videos: StudentVideo[] }) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', error: false });
  const q = `userEmail=${encodeURIComponent(userEmail)}`;
  const id = url.trim() ? extractYouTubeId(url.trim()) : null;
  const duplicate = id !== null && videos.some((v) => v.youtube_id === id);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || duplicate) return;
    setSaving(true);
    setMessage({ text: '', error: false });
    try {
      await send(`/api/admin/videos?${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, youtubeUrl: url.trim(), description: note.trim() || null }),
      });
      setUrl('');
      setNote('');
      setMessage({ text: 'Video added.', error: false });
      onChanged();
    } catch (err) {
      setMessage({ text: (err as Error).message, error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ToolCard label={`Add a video for ${studentName}`}>
      <form onSubmit={add} className="space-y-2">
        <div className="flex items-center gap-3">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a YouTube link"
            aria-label="YouTube link"
            inputMode="url"
            className="admin-input min-w-0 flex-1"
          />
          {id && !duplicate && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`https://img.youtube.com/vi/${id}/mqdefault.jpg`} alt="" className="h-10 w-16 shrink-0 rounded object-cover" />
          )}
        </div>
        {url.trim() && !id && <p className="text-sm text-[var(--admin-danger)]">That doesn&apos;t look like a YouTube link.</p>}
        {duplicate && <p className="text-sm text-[var(--admin-attention)]">{studentName} already has this video.</p>}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note for the student (optional)"
          aria-label="Video note"
          rows={2}
          className="admin-input w-full"
        />
        <button type="submit" disabled={saving || !id || duplicate} className="admin-btn admin-btn-primary w-full">
          {saving ? 'Adding…' : 'Add video'}
        </button>
      </form>
      <Message text={message.text} error={message.error} />
      <ManageList
        heading={`${studentName}'s videos`}
        items={videos}
        label={(v) => v.title || v.youtube_id}
        onDelete={async (v) => {
          try {
            await send(`/api/admin/videos?${q}&videoId=${v.id}`, { method: 'DELETE' });
            onChanged();
          } catch (err) {
            setMessage({ text: (err as Error).message, error: true });
          }
        }}
      />
    </ToolCard>
  );
}

// ---------------- Play along ----------------

export function PlayAlongTools({ studentId, studentName, onChanged }: Omit<Common, 'userEmail'>) {
  return (
    <ToolCard label={`Choose play-along tracks for ${studentName}`}>
      <p className="mb-3 text-sm text-[var(--admin-muted)]">Tick what {studentName} should see, then save. The preview below updates.</p>
      <StudentPracticeAssignment studentId={studentId} onSaved={onChanged} />
    </ToolCard>
  );
}
