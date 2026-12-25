import { parseExhibitId, parsePostSlug, parseRoomSlug } from '@/features/navigation/deepLinkParams';

export type ExhibitQrTarget =
  | { kind: 'exhibit'; exhibitId: string; roomSlug?: string }
  | { kind: 'room'; slug: string; exhibitId?: string }
  | { kind: 'post'; slug: string }
  | { kind: 'invalid' };

const MAX_LENGTH = 2048;
const LINK = /^(https?|auramuseum):\/\/(.*)$/i;

function decode(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

function queryParams(query: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const [rawKey, ...rest] = pair.split('=');
    const key = rawKey ? decode(rawKey) : undefined;
    const value = decode(rest.join('=').replace(/\+/g, ' '));
    if (key && value !== undefined && !(key in params)) params[key] = value;
  }
  return params;
}

/**
 * Đọc nội dung mã QR hiện vật thành đích điều hướng trong app (Phase 6). Hỗ trợ:
 * 1. Link web rút gọn `https://<host>/e/<uuid>` (kể cả `/exhibit/<uuid>?slug=` và `/room/<slug>`).
 * 2. Deep link app `auramuseum://exhibit/<uuid>?slug=...`, `auramuseum://e/<uuid>`, `auramuseum://room/<slug>`.
 * 3. Link web của hiện vật `/collection/<phòng>/exhibits/<uuid>` và bài viết `/posts/<slug>`.
 * 4. UUID hiện vật thuần.
 * Chỉ trích mã hiện vật/phòng để mở màn trong app, không bao giờ mở URL ngoài; host web vì thế không cần
 * khớp danh sách nào. Mọi thứ khác → `invalid`.
 */
export function parseExhibitQr(raw: string): ExhibitQrTarget {
  const text = raw.trim();
  if (!text || text.length > MAX_LENGTH) return { kind: 'invalid' };

  const bareId = parseExhibitId(text);
  if (bareId) return { kind: 'exhibit', exhibitId: bareId };

  const link = LINK.exec(text);
  if (!link) return { kind: 'invalid' };
  const scheme = link[1]!.toLowerCase();
  // Web: bỏ host. Deep link app: phần sau `://` chính là đường dẫn (`exhibit/<id>`).
  const rest = scheme === 'auramuseum' ? `/${link[2]}` : link[2]!.replace(/^[^/?#]*/, '');
  const [beforeHash = ''] = rest.split('#');
  const queryStart = beforeHash.indexOf('?');
  const path = queryStart >= 0 ? beforeHash.slice(0, queryStart) : beforeHash;
  const params = queryStart >= 0 ? queryParams(beforeHash.slice(queryStart + 1)) : {};
  const segments = path.split('/').filter(Boolean).map(decode);
  if (segments.some((segment) => segment === undefined)) return { kind: 'invalid' };

  const [collection, webRoom, exhibits, webExhibit] = segments.slice(-4);
  if (collection === 'collection' && exhibits === 'exhibits') {
    const exhibitId = parseExhibitId(webExhibit);
    const roomSlug = parseRoomSlug(webRoom);
    return exhibitId && roomSlug ? { kind: 'exhibit', exhibitId, roomSlug } : { kind: 'invalid' };
  }

  // Cho phép tiền tố đường dẫn (web đặt dưới thư mục con): chỉ xét 2 đoạn cuối.
  const [type, value] = segments.slice(-2) as [string | undefined, string | undefined];
  if (type === 'e' || type === 'exhibit') {
    const exhibitId = parseExhibitId(value);
    if (!exhibitId) return { kind: 'invalid' };
    const roomSlug = parseRoomSlug(params.slug ?? params.roomSlug);
    return roomSlug ? { kind: 'exhibit', exhibitId, roomSlug } : { kind: 'exhibit', exhibitId };
  }
  if (type === 'posts') {
    const slug = parsePostSlug(value);
    return slug ? { kind: 'post', slug } : { kind: 'invalid' };
  }
  if (type === 'room') {
    const slug = parseRoomSlug(value);
    if (!slug) return { kind: 'invalid' };
    const exhibitId = parseExhibitId(params.exhibitId);
    return exhibitId ? { kind: 'room', slug, exhibitId } : { kind: 'room', slug };
  }
  return { kind: 'invalid' };
}
