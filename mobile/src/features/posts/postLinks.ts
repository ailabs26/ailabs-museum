import type { Href } from 'expo-router';
import { parseExhibitId, parsePostSlug, parseRoomSlug } from '@/features/navigation/deepLinkParams';

/** Chỉ cho phép đường dẫn nội bộ, http(s) và mailto. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const href = value.trim();
  if (/^\/(?![/\\])/.test(href)) return href;
  return /^(https?:\/\/[^\s/]|mailto:[^\s])/i.test(href) ? href : null;
}

/** Đường dẫn của web (`/room/x?exhibitId=…`, `/exhibit/…`, `/posts/…`) → màn tương ứng trong app. */
export function toAppHref(path: string): Href | null {
  const [beforeHash = ''] = path.split('#');
  const [pathname = '', query = ''] = beforeHash.split('?');
  const [section, value, ...rest] = pathname.split('/').filter(Boolean);
  if (section === 'collection' && rest.length === 2 && rest[0] === 'exhibits') {
    const exhibitId = parseExhibitId(rest[1]);
    const room = parseRoomSlug(value);
    return exhibitId && room ? { pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug: room } } : null;
  }
  if (rest.length) return null;
  const param = (name: string) => new RegExp(`(?:^|&)${name}=([^&]*)`).exec(query)?.[1];
  if (!section) return '/';
  if (!value) {
    if (section === 'posts') return '/posts';
    if (section === 'collection') {
      const room = parseRoomSlug(param('room'));
      return room ? { pathname: '/catalogue/[slug]', params: { slug: room } } : '/collection';
    }
    if (section === 'rooms' || section === 'tour') return '/tour';
    return null;
  }
  if (section === 'posts') {
    const post = parsePostSlug(value);
    return post ? { pathname: '/posts/[slug]', params: { slug: post } } : null;
  }
  const slug = parseRoomSlug(value);
  if (section === 'exhibit' || section === 'e') {
    const exhibitId = parseExhibitId(value);
    const room = parseRoomSlug(param('slug') ?? param('roomSlug'));
    return exhibitId ? { pathname: '/exhibit/[exhibitId]', params: room ? { exhibitId, slug: room } : { exhibitId } } : null;
  }
  if (section === 'room' && slug) {
    const exhibitId = parseExhibitId(param('exhibitId'));
    return { pathname: '/room/[slug]', params: exhibitId ? { slug, exhibitId } : { slug } };
  }
  return null;
}

/** Mã video YouTube từ mọi dạng liên kết quen thuộc; không khớp thì trả null. */
export function youtubeId(src: unknown): string | null {
  if (typeof src !== 'string') return null;
  const link = /^https?:\/\/(?:www\.|m\.)?(youtu\.be|youtube\.com|youtube-nocookie\.com)\/([^#]*)/i.exec(src);
  if (!link) return null;
  const rest = link[2]!;
  const id = link[1]!.toLowerCase() === 'youtu.be'
    ? /^[^/?]+/.exec(rest)?.[0]
    : /[?&]v=([^&]+)/.exec(rest)?.[1] ?? /^(?:embed|shorts|live)\/([^/?]+)/.exec(rest)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
