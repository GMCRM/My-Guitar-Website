import { NextRequest, NextResponse } from 'next/server';
import { resolveActorContext, supabaseAdmin } from '../../_utils/teacherAuth';
import { extractYouTubeId } from '@/lib/youtubeId';

async function youTubeTitle(id: string) {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`);
    if (res.ok) return ((await res.json()).title as string) || null;
  } catch {
    // Title is optional.
  }
  return null;
}

// GET — list all backing tracks
export async function GET(request: NextRequest) {
  const userEmail = request.nextUrl.searchParams.get('userEmail');
  const actor = await resolveActorContext(userEmail);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  if (!actor.isSuperAdmin && !actor.permissions.can_assign_practice) {
    return NextResponse.json({ error: 'Unauthorized - Practice assignment permission required' }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from('backing_tracks')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true, data });
}

// POST — create a new backing track
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userEmail } = body;
    let { name, audio_url } = body as { name?: string; audio_url?: string };

    const actor = await resolveActorContext(userEmail);
    if (!actor || !actor.isSuperAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // A backing track is an uploaded audio file or a YouTube video (played through YouTube's player).
    const youtubeId = body.youtube_url ? extractYouTubeId(String(body.youtube_url)) : null;
    if (body.youtube_url && !youtubeId) {
      return NextResponse.json({ error: 'That is not a YouTube link' }, { status: 400 });
    }
    if (youtubeId) {
      audio_url = `https://www.youtube.com/watch?v=${youtubeId}`;
      if (!name?.trim()) name = (await youTubeTitle(youtubeId)) || `YouTube ${youtubeId}`;
    }
    name = name?.trim();

    if (!name || !audio_url) {
      return NextResponse.json({ error: 'Name and audio_url are required' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
      .from('backing_tracks')
      .insert({ name, audio_url })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
}
