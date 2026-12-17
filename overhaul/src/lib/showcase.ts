// Server-side loaders for the public home page. Each returns an empty list if
// the database can't be reached, so the page still renders.
import { createClient } from '@supabase/supabase-js';

export interface Song {
  id: number;
  title: string;
  url: string;
}

export interface Performance {
  id: string;
  youtubeId: string;
  title: string;
}

export interface PostSummary {
  id: string;
  title: string;
  excerpt: string;
  date: string;
  imageUrl?: string | null;
}

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function publicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

/** Original songs, in the order set in the admin panel (same source as /api/music/audio). */
export async function loadSongs(): Promise<Song[]> {
  try {
    const client = serviceClient();
    if (!client) return [];
    const { data, error } = await client
      .from('music_audio_tracks')
      .select('id, title, public_url, display_order, created_at')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data || [])
      .filter((row) => row.public_url)
      .map((row) => ({ id: row.id, title: row.title, url: row.public_url }));
  } catch (error) {
    console.error('Home page: could not load songs', error);
    return [];
  }
}

/** Performance videos, in admin order (same source as /api/music/videos). */
export async function loadPerformances(): Promise<Performance[]> {
  try {
    const client = serviceClient();
    if (!client) return [];
    const { data, error } = await client
      .from('music_videos')
      .select('id, youtube_id, title, display_order, created_at')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data || [])
      .filter((row) => row.youtube_id)
      .map((row) => ({ id: String(row.id), youtubeId: row.youtube_id, title: row.title || 'Performance' }));
  } catch (error) {
    console.error('Home page: could not load performances', error);
    return [];
  }
}

/** The newest published blog posts. Uses the public key, so only posts visitors may read. */
export async function loadLatestPosts(limit = 3): Promise<PostSummary[]> {
  try {
    const client = publicClient();
    if (!client) return [];
    const { data, error } = await client
      .from('blog_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit * 2);
    if (error) throw error;
    return (data || [])
      .filter((post) => post.published !== false)
      .slice(0, limit)
      .map((post) => ({
        id: String(post.id),
        title: post.title,
        excerpt: post.excerpt || '',
        date: post.published_at || post.created_at,
        imageUrl: post.image_url,
      }));
  } catch (error) {
    console.error('Home page: could not load posts', error);
    return [];
  }
}
