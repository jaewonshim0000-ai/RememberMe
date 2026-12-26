/**
 * Songs that play from YouTube. Only the video's id is kept: YouTube's rules
 * don't let an app save the music itself, play it out of sight, or hide its
 * player, so these play on the Music page and never in the background.
 */

const LINK = /(?:https?:\/\/)?(?:[\w-]+\.)?\b(?:youtube(?:-nocookie)?\.com|youtu\.be)\/\S+/i;
const ID = /^[\w-]{11}$/;

/** The video in a YouTube link, however it was copied or shared. Null if there isn't one. */
export function youTubeId(text: string): string | null {
  const link = text.match(LINK)?.[0];
  if (!link) return null;
  const url = new URL(/^https?:/i.test(link) ? link : `https://${link}`);
  const [first, second] = url.pathname.split('/').filter(Boolean);
  const id = url.hostname.endsWith('youtu.be') ? first : (url.searchParams.get('v') ?? (/^(shorts|embed|live|v)$/.test(first) ? second : null));
  return id && ID.test(id) ? id : null;
}

export const thumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** YouTube's player with nothing remembered about who watches (its "privacy-enhanced" address). */
export const playerUrl = (id: string, origin: string) =>
  `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin, widget_referrer: APP })}`;

/** How the app tells YouTube which app it is. */
const APP = 'https://com.familiarplace.app';

/** What the player is asked for once it has loaded, so it says when it starts, ends or fails. */
export const PLAYER_ASKS = [
  '{"event":"listening","id":1}',
  '{"event":"command","func":"addEventListener","args":["onStateChange"],"id":1}',
  '{"event":"command","func":"addEventListener","args":["onError"],"id":1}',
];

/** A page holding just the player, for the iPhone's own web view. It passes on what the player says. */
export const playerPage = (id: string) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#000;overflow:hidden;display:block}</style>
<iframe allow="autoplay; encrypted-media; fullscreen" src="${playerUrl(id, APP).replaceAll('&', '&amp;')}"></iframe>
<script>
const f = document.querySelector('iframe');
addEventListener('message', (e) => { if (e.source === f.contentWindow) webkit.messageHandlers.song.postMessage(String(e.data)); });
f.onload = () => { for (const ask of ${JSON.stringify(PLAYER_ASKS)}) f.contentWindow.postMessage(ask, '*'); };
</script>`;

export type PlayerNews = 'alive' | 'ended' | 'failed';

/** One message from the player, in the only words the app needs. */
export function playerNews(message: unknown): PlayerNews | null {
  try {
    const { event, info } = JSON.parse(String(message)) as { event?: string; info?: number | { playerState?: number } };
    if (event === 'onError') return 'failed';
    const state = typeof info === 'object' ? info?.playerState : event === 'onStateChange' ? info : undefined;
    return state === 0 ? 'ended' : event ? 'alive' : null;
  } catch {
    return null;
  }
}

export interface VideoName {
  title: string;
  artist: string;
}

/** "Artist - Song (Official Video)" says who and what; otherwise the channel says who. */
export function songName(title: string, channel: string): VideoName {
  const clean = title
    .replace(/\s*[([][^)\]]*\b(official|audio|video|lyrics?|visuali[sz]er|remaster(ed)?|hd|hq|4k)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const [, who, what] = clean.match(/^(.+?)\s+[-–—]\s+(.+)$/) ?? [];
  return who && what ? { artist: who, title: what } : { artist: channel.replace(/\s+-\s+Topic$|VEVO$/i, '').trim(), title: clean };
}

/**
 * Asks YouTube what a video is called, and so whether it can play here.
 * Null when it can't be asked, such as with no internet: the link may still be fine.
 */
export async function lookUp(id: string): Promise<VideoName | 'gone' | 'blocked' | null> {
  try {
    const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${watch}`);
    if (res.status === 401 || res.status === 403) return 'blocked';
    if (res.status === 400 || res.status === 404) return 'gone';
    if (!res.ok) return null;
    const { title = '', author_name = '' } = (await res.json()) as { title?: string; author_name?: string };
    return songName(title, author_name);
  } catch {
    return null;
  }
}
