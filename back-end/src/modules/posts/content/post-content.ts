import { BadRequestException } from '@nestjs/common';

/**
 * Nội dung bài viết = tài liệu JSON của trình soạn thảo khối (TipTap/ProseMirror) ở CMS.
 *
 * Server KHÔNG tin JSON gửi lên: `sanitizePostContent` dựng lại tài liệu chỉ từ các node/mark/attr trong danh sách
 * cho phép (bỏ phần lạ thay vì lỗi, để bài dán từ nơi khác vẫn lưu được), giới hạn độ sâu/số node/độ dài, chặn
 * link không phải http(s)/mailto, chỉ nhận video YouTube. Ảnh chỉ lưu `mediaId` — URL do server dựng khi đọc
 * (`withImageUrls`), nên không thể nhúng ảnh/tracker từ nguồn ngoài và media xóa đi thì ảnh cũng thôi hiện.
 */
export interface PostNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PostNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface PostDoc extends PostNode {
  type: 'doc';
  content: PostNode[];
}

export const EMPTY_DOC: PostDoc = { type: 'doc', content: [{ type: 'paragraph' }] };

const MAX_DEPTH = 12;
const MAX_NODES = 5000;
const MAX_TEXT = 200_000;
const MAX_ALT = 300;
const MAX_CAPTION = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALIGNS = new Set(['left', 'center', 'right', 'justify']);
const IMAGE_WIDTHS = new Set(['normal', 'wide', 'full']);
const CODE_LANGUAGE = /^[a-z0-9+#-]{1,24}$/i;
const YOUTUBE_ID = /^[\w-]{11}$/;

/** Khối được phép ở cấp tài liệu/trong blockquote/listItem. */
const BLOCKS = new Set([
  'paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock', 'horizontalRule', 'image', 'youtube',
]);
const INLINE = new Set(['text', 'hardBreak']);
const MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code', 'highlight', 'link']);

interface Budget { nodes: number; text: number }

function str(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, max);
  return trimmed || undefined;
}

/** `https://…`, `http://…`, `mailto:…` hoặc đường dẫn nội bộ `/…` (không `//host`). */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const href = value.trim();
  if (href.length === 0 || href.length > 2048) return null;
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  try {
    const url = new URL(href);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Lấy id video từ mọi dạng URL YouTube phổ biến; còn lại trả null. */
export function youtubeId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.replace(/^(www\.|m\.)/, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = url.pathname.slice(1);
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null;
    }
    return id && YOUTUBE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

function count(budget: Budget) {
  budget.nodes += 1;
  if (budget.nodes > MAX_NODES) throw new BadRequestException(`Bài viết quá dài (tối đa ${MAX_NODES} khối/đoạn)`);
}

function marks(raw: unknown): PostNode['marks'] {
  if (!Array.isArray(raw)) return undefined;
  const out: NonNullable<PostNode['marks']> = [];
  const seen = new Set<string>();
  for (const mark of raw as { type?: unknown; attrs?: Record<string, unknown> }[]) {
    if (typeof mark?.type !== 'string' || !MARKS.has(mark.type) || seen.has(mark.type)) continue;
    if (mark.type === 'link') {
      const href = safeHref(mark.attrs?.href);
      if (!href) continue;
      out.push({ type: 'link', attrs: { href } });
    } else {
      out.push({ type: mark.type });
    }
    seen.add(mark.type);
  }
  return out.length ? out : undefined;
}

function inline(raw: unknown, budget: Budget): PostNode[] {
  if (!Array.isArray(raw)) return [];
  const out: PostNode[] = [];
  for (const node of raw as PostNode[]) {
    if (!node || typeof node.type !== 'string' || !INLINE.has(node.type)) continue;
    count(budget);
    if (node.type === 'hardBreak') { out.push({ type: 'hardBreak' }); continue; }
    if (typeof node.text !== 'string' || node.text.length === 0) continue;
    budget.text += node.text.length;
    if (budget.text > MAX_TEXT) throw new BadRequestException(`Bài viết quá dài (tối đa ${MAX_TEXT} ký tự)`);
    const nodeMarks = marks(node.marks);
    out.push(nodeMarks ? { type: 'text', text: node.text, marks: nodeMarks } : { type: 'text', text: node.text });
  }
  return out;
}

function align(attrs: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  const value = attrs?.textAlign;
  return typeof value === 'string' && ALIGNS.has(value) && value !== 'left' ? { textAlign: value } : undefined;
}

function withAttrs(node: PostNode, attrs: Record<string, unknown> | undefined): PostNode {
  return attrs && Object.keys(attrs).length ? { ...node, attrs } : node;
}

function blocks(raw: unknown, budget: Budget, depth: number): PostNode[] {
  if (!Array.isArray(raw)) return [];
  if (depth > MAX_DEPTH) throw new BadRequestException('Bài viết lồng khối quá sâu');
  const out: PostNode[] = [];
  for (const node of raw as PostNode[]) {
    const clean = block(node, budget, depth);
    if (clean) out.push(clean);
  }
  return out;
}

function listItems(raw: unknown, budget: Budget, depth: number): PostNode[] {
  if (!Array.isArray(raw)) return [];
  const out: PostNode[] = [];
  for (const item of raw as PostNode[]) {
    if (item?.type !== 'listItem') continue;
    count(budget);
    const content = blocks(item.content, budget, depth + 1);
    out.push({ type: 'listItem', content: content.length ? content : [{ type: 'paragraph' }] });
  }
  return out;
}

function block(node: PostNode, budget: Budget, depth: number): PostNode | null {
  if (!node || typeof node.type !== 'string' || !BLOCKS.has(node.type)) return null;
  count(budget);
  const attrs = node.attrs ?? {};
  switch (node.type) {
    case 'paragraph':
      return withAttrs({ type: 'paragraph', content: inline(node.content, budget) }, align(attrs));
    case 'heading': {
      const level = Number(attrs.level);
      return {
        type: 'heading',
        attrs: { level: [2, 3, 4].includes(level) ? level : 2, ...align(attrs) },
        content: inline(node.content, budget),
      };
    }
    case 'bulletList': {
      const items = listItems(node.content, budget, depth);
      return items.length ? { type: 'bulletList', content: items } : null;
    }
    case 'orderedList': {
      const items = listItems(node.content, budget, depth);
      const start = Number(attrs.start);
      return items.length
        ? withAttrs({ type: 'orderedList', content: items }, Number.isInteger(start) && start > 1 && start < 10_000 ? { start } : undefined)
        : null;
    }
    case 'blockquote': {
      const content = blocks(node.content, budget, depth + 1);
      return content.length ? { type: 'blockquote', content } : null;
    }
    case 'codeBlock': {
      // Code giữ nguyên văn bản, bỏ mọi mark.
      const content = inline(node.content, budget).filter((n) => n.type === 'text').map((n) => ({ type: 'text', text: n.text }));
      const language = typeof attrs.language === 'string' && CODE_LANGUAGE.test(attrs.language) ? attrs.language : undefined;
      return withAttrs({ type: 'codeBlock', content }, language ? { language } : undefined);
    }
    case 'horizontalRule':
      return { type: 'horizontalRule' };
    case 'image': {
      const mediaId = typeof attrs.mediaId === 'string' && UUID.test(attrs.mediaId) ? attrs.mediaId.toLowerCase() : null;
      if (!mediaId) return null;
      const width = typeof attrs.width === 'string' && IMAGE_WIDTHS.has(attrs.width) ? attrs.width : 'normal';
      const clean: Record<string, unknown> = { mediaId, width };
      const alt = str(attrs.alt, MAX_ALT);
      const caption = str(attrs.caption, MAX_CAPTION);
      if (alt) clean.alt = alt;
      if (caption) clean.caption = caption;
      return { type: 'image', attrs: clean };
    }
    case 'youtube': {
      const id = youtubeId(attrs.src);
      return id ? { type: 'youtube', attrs: { src: `https://www.youtube.com/watch?v=${id}` } } : null;
    }
    default:
      return null;
  }
}

/** Làm sạch tài liệu JSON từ trình soạn thảo. Ném 400 khi không phải tài liệu hoặc vượt giới hạn. */
export function sanitizePostContent(raw: unknown): PostDoc {
  if (!raw || typeof raw !== 'object' || (raw as PostNode).type !== 'doc') {
    throw new BadRequestException('Nội dung bài viết không hợp lệ');
  }
  const content = blocks((raw as PostNode).content, { nodes: 0, text: 0 }, 0);
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

function walk(node: PostNode, visit: (node: PostNode) => void) {
  visit(node);
  node.content?.forEach((child) => walk(child, visit));
}

/** Id media của mọi ảnh trong bài (không trùng, theo thứ tự xuất hiện). */
export function imageMediaIds(doc: PostDoc): string[] {
  const ids = new Set<string>();
  walk(doc, (node) => {
    if (node.type === 'image' && typeof node.attrs?.mediaId === 'string') ids.add(node.attrs.mediaId);
  });
  return [...ids];
}

export interface ImageSource { url: string; width: number | null; height: number | null }

/**
 * Bản sao tài liệu với `src` (+ kích thước) cho từng ảnh. Ảnh không còn nguồn (media đã xóa/không phân phối)
 * bị bỏ khỏi bản trả về, không để lại khung ảnh hỏng.
 */
export function withImageUrls(doc: PostDoc, sources: ReadonlyMap<string, ImageSource>): PostDoc {
  const map = (node: PostNode): PostNode | null => {
    if (node.type === 'image') {
      const source = sources.get(String(node.attrs?.mediaId));
      if (!source) return null;
      return { ...node, attrs: { ...node.attrs, src: source.url, naturalWidth: source.width, naturalHeight: source.height } };
    }
    if (!node.content) return node;
    return { ...node, content: node.content.map(map).filter((n): n is PostNode => n !== null) };
  };
  return map(doc) as PostDoc;
}

/** Văn bản thuần của bài (để tạo đoạn trích, ước tính thời gian đọc, tìm kiếm). */
export function plainText(doc: PostDoc): string {
  const parts: string[] = [];
  const visit = (node: PostNode) => {
    if (node.type === 'text' && node.text) parts.push(node.text);
    if (node.type === 'image' && typeof node.attrs?.caption === 'string') parts.push(node.attrs.caption);
    node.content?.forEach(visit);
    if (BLOCKS.has(node.type) || node.type === 'hardBreak') parts.push(' ');
  };
  visit(doc);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/** Phút đọc ước tính (~220 từ/phút), tối thiểu 1. */
export function readingMinutes(doc: PostDoc): number {
  const words = plainText(doc).split(' ').filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

/** Đoạn trích tự động: cắt ở ranh giới từ, tối đa `max` ký tự. */
export function autoExcerpt(doc: PostDoc, max = 220): string {
  const text = plainText(doc);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).trimEnd()}…`;
}

/** Slug từ tiêu đề tiếng Việt: bỏ dấu, đ→d, chỉ còn a-z0-9 và gạch nối. */
export function slugify(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '') || 'bai-viet';
}
