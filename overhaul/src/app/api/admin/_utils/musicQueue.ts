import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from './teacherAuth';

type QueueTable = 'music_videos' | 'music_audio_tracks';

/** Ids in queue order. */
export async function queueIds(table: QueueTable): Promise<number[]> {
  const { data, error } = await supabaseAdmin
    .from(table)
    .select('id')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map((row) => Number(row.id));
}

/** Writes display_order 0..n-1 in the given order, skipping rows already in place. */
export async function writeOrder(table: QueueTable, ids: number[]) {
  const results = await Promise.all(ids.map((id, index) => supabaseAdmin.from(table).update({ display_order: index }).eq('id', id)));
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
}

/** Puts newly inserted ids at the start or end of the queue. */
export async function placeInQueue(table: QueueTable, newIds: number[], position: 'start' | 'end') {
  const existing = (await queueIds(table)).filter((id) => !newIds.includes(id));
  await writeOrder(table, position === 'start' ? [...newIds, ...existing] : [...existing, ...newIds]);
}

/** The public pages cache for five minutes; show admin changes right away. */
export function refreshPublicMusic() {
  try {
    revalidatePath('/music');
    revalidatePath('/');
  } catch (error) {
    console.error('Could not refresh public music pages', error);
  }
}

export function parsePosition(value: unknown, fallback: 'start' | 'end'): 'start' | 'end' {
  return value === 'start' || value === 'end' ? value : fallback;
}
