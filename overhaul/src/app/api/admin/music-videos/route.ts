import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, resolveActorContext } from '../_utils/teacherAuth';
import { extractYouTubeId } from '@/lib/youtubeId';
import { parsePosition, placeInQueue, queueIds, refreshPublicMusic, writeOrder } from '../_utils/musicQueue';

async function fetchVideoData(videoId: string) {
  try {
    const response = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
    if (response.ok) {
      const data = await response.json();
      return {
        title: data.title,
        author_name: data.author_name,
        thumbnail_url: data.thumbnail_url,
      };
    }
  } catch (error) {
    console.error('Error fetching video data:', error);
  }

  return {
    title: `Video ${videoId}`,
    author_name: 'Grant Matai Cross',
    thumbnail_url: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
  };
}

async function requireVideoManager(userEmail?: string | null) {
  const actor = await resolveActorContext(userEmail);

  if (!actor) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 403 }), actor: null };
  }

  if (!actor.isSuperAdmin && !actor.permissions.can_upload_videos) {
    return {
      error: NextResponse.json({ error: 'Unauthorized - Video management permission required' }, { status: 403 }),
      actor: null
    };
  }

  return { error: null, actor };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('userEmail');

    const auth = await requireVideoManager(userEmail);
    if (auth.error) {
      return auth.error;
    }

    const { data, error } = await supabaseAdmin
      .from('music_videos')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error loading music videos:', error);
      return NextResponse.json({ error: 'Failed to load videos' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });
  } catch (error) {
    console.error('Error in admin music videos GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('userEmail');

    const auth = await requireVideoManager(userEmail);
    if (auth.error) {
      return auth.error;
    }

    const body = await request.json();
    // One link (older admin page) or several, pasted one per line.
    const inputs: string[] = (Array.isArray(body?.youtubeUrls) ? body.youtubeUrls : [body?.youtubeUrl])
      .map((value: unknown) => String(value ?? '').trim())
      .filter(Boolean)
      .slice(0, 50);
    if (inputs.length === 0) {
      return NextResponse.json({ error: 'YouTube URL is required' }, { status: 400 });
    }
    const position = parsePosition(body?.position, 'start');

    const { data: existingRows } = await supabaseAdmin.from('music_videos').select('youtube_id');
    const known = new Set((existingRows || []).map((row) => row.youtube_id));

    const added: Record<string, unknown>[] = [];
    const skipped: { input: string; reason: string }[] = [];
    for (const input of inputs) {
      const youtubeId = extractYouTubeId(input);
      if (!youtubeId) {
        skipped.push({ input, reason: 'Not a YouTube link' });
        continue;
      }
      if (known.has(youtubeId)) {
        skipped.push({ input, reason: 'Already in the queue' });
        continue;
      }
      known.add(youtubeId);
      const videoData = await fetchVideoData(youtubeId);
      const { data, error } = await supabaseAdmin
        .from('music_videos')
        .insert({
          youtube_id: youtubeId,
          title: videoData.title,
          author_name: videoData.author_name,
          thumbnail_url: videoData.thumbnail_url,
          display_order: 100000 + added.length,
        })
        .select('*')
        .single();
      if (error || !data) {
        console.error('Error adding music video:', error);
        skipped.push({ input, reason: 'Could not be saved' });
        continue;
      }
      added.push(data);
    }

    if (added.length > 0) {
      await placeInQueue('music_videos', added.map((row) => Number(row.id)), position);
      refreshPublicMusic();
    }

    if (added.length === 0) {
      const reason = skipped[0]?.reason;
      const status = reason === 'Already in the queue' ? 409 : reason === 'Not a YouTube link' ? 400 : 500;
      return NextResponse.json(
        {
          error:
            reason === 'Already in the queue'
              ? 'This YouTube video is already in your music list'
              : reason === 'Not a YouTube link'
                ? 'Invalid YouTube URL'
                : 'Failed to add video',
          skipped,
        },
        { status }
      );
    }

    return NextResponse.json({ success: true, data: added[0], added, skipped });
  } catch (error) {
    console.error('Error in admin music videos POST:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('userEmail');

    const auth = await requireVideoManager(userEmail);
    if (auth.error) {
      return auth.error;
    }

    const body = await request.json();

    // Rename one video (the title shown on the public music page).
    if (body?.videoId !== undefined && typeof body?.title === 'string') {
      const title = body.title.trim().slice(0, 200);
      if (!title) return NextResponse.json({ error: 'Title is required' }, { status: 400 });
      const { data, error } = await supabaseAdmin
        .from('music_videos')
        .update({ title })
        .eq('id', Number(body.videoId))
        .select('*')
        .maybeSingle();
      if (error) {
        console.error('Error renaming music video:', error);
        return NextResponse.json({ error: 'Failed to rename video' }, { status: 500 });
      }
      if (!data) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
      refreshPublicMusic();
      return NextResponse.json({ success: true, data });
    }

    const orderedVideoIds = Array.isArray(body?.orderedVideoIds) ? body.orderedVideoIds : null;

    if (!orderedVideoIds || orderedVideoIds.length === 0) {
      return NextResponse.json({ error: 'orderedVideoIds is required' }, { status: 400 });
    }

    const normalizedIds = orderedVideoIds
      .map((id: unknown) => Number(id))
      .filter((id: number) => Number.isFinite(id));

    if (normalizedIds.length !== orderedVideoIds.length) {
      return NextResponse.json({ error: 'orderedVideoIds contains invalid ids' }, { status: 400 });
    }

    try {
      // Any video missing from the list keeps its place after the listed ones.
      const rest = (await queueIds('music_videos')).filter((id) => !normalizedIds.includes(id));
      await writeOrder('music_videos', [...normalizedIds, ...rest]);
    } catch (orderError) {
      console.error('Error updating music video order:', orderError);
      return NextResponse.json({ error: 'Failed to reorder videos' }, { status: 500 });
    }

    refreshPublicMusic();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in admin music videos PATCH:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('userEmail');
    const videoId = searchParams.get('videoId');

    const auth = await requireVideoManager(userEmail);
    if (auth.error) {
      return auth.error;
    }

    if (!videoId) {
      return NextResponse.json({ error: 'Video ID is required' }, { status: 400 });
    }

    const numericVideoId = Number(videoId);
    if (!Number.isFinite(numericVideoId)) {
      return NextResponse.json({ error: 'Invalid video ID' }, { status: 400 });
    }

    const { error: deleteError } = await supabaseAdmin
      .from('music_videos')
      .delete()
      .eq('id', numericVideoId);

    if (deleteError) {
      console.error('Error deleting music video:', deleteError);
      return NextResponse.json({ error: 'Failed to delete video' }, { status: 500 });
    }

    const { data: remainingVideos, error: remainingError } = await supabaseAdmin
      .from('music_videos')
      .select('id')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (remainingError) {
      console.error('Error loading remaining videos:', remainingError);
      return NextResponse.json({ error: 'Video deleted, but reorder failed' }, { status: 500 });
    }

    const reorderUpdates = (remainingVideos || []).map((video, index) =>
      supabaseAdmin
        .from('music_videos')
        .update({ display_order: index })
        .eq('id', video.id)
    );

    const reorderResults = await Promise.all(reorderUpdates);
    const reorderFailed = reorderResults.find((result) => result.error);
    if (reorderFailed?.error) {
      console.error('Error normalizing order after delete:', reorderFailed.error);
      return NextResponse.json({ error: 'Video deleted, but reorder failed' }, { status: 500 });
    }

    refreshPublicMusic();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in admin music videos DELETE:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}