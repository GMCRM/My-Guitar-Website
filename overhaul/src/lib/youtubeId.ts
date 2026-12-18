// Shared by the admin page (to check links as they're pasted) and the API.

/**
 * The 11-character video id from any usual YouTube link: watch?v=, youtu.be,
 * shorts, live, embed, mobile and music.youtube.com, with or without extra
 * parameters like &t= or ?si=. A bare id also works.
 */
export function extractYouTubeId(input: string): string | null {
  const text = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(text)) return text;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] || null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v');
    const match = url.pathname.match(/^\/(?:shorts|live|embed|v|e)\/([^/?#]+)/);
    if (!id && match) id = match[1];
  }
  return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
}
