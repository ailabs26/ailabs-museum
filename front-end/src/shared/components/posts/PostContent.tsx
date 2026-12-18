import { Fragment, type CSSProperties, type ReactNode } from 'react';
import type { PostNode } from '@/services/posts.service';
import classes from './PostContent.module.css';

/** Link an toàn: http(s), mailto hoặc đường dẫn nội bộ — server đã lọc, ở đây lọc lại cho chắc. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

export function youtubeId(src: unknown): string | null {
  if (typeof src !== 'string') return null;
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^(www\.|m\.)/, '');
    const id = host === 'youtu.be' ? url.pathname.slice(1)
      : host === 'youtube.com' || host === 'youtube-nocookie.com'
        ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
        : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

const align = (node: PostNode): CSSProperties | undefined => {
  const value = node.attrs?.textAlign;
  return value === 'center' || value === 'right' || value === 'justify' ? { textAlign: value } : undefined;
};

function text(node: PostNode, key: number): ReactNode {
  let out: ReactNode = node.text ?? '';
  for (const mark of node.marks ?? []) {
    switch (mark.type) {
      case 'bold': out = <strong>{out}</strong>; break;
      case 'italic': out = <em>{out}</em>; break;
      case 'underline': out = <u>{out}</u>; break;
      case 'strike': out = <s>{out}</s>; break;
      case 'code': out = <code>{out}</code>; break;
      case 'highlight': out = <mark>{out}</mark>; break;
      case 'link': {
        const href = safeHref(mark.attrs?.href);
        if (!href) break;
        const external = /^https?:/.test(href) && !href.startsWith(window.location.origin);
        out = <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})}>{out}</a>;
        break;
      }
      default: break;
    }
  }
  return <Fragment key={key}>{out}</Fragment>;
}

function inline(nodes: PostNode[] | undefined): ReactNode {
  return nodes?.map((node, i) => (node.type === 'hardBreak' ? <br key={i} /> : node.type === 'text' ? text(node, i) : null));
}

function block(node: PostNode, key: number): ReactNode {
  switch (node.type) {
    case 'paragraph':
      return <p key={key} style={align(node)}>{inline(node.content)}</p>;
    case 'heading': {
      const level = node.attrs?.level === 3 ? 'h3' : node.attrs?.level === 4 ? 'h4' : 'h2';
      const Tag = level;
      return <Tag key={key} style={align(node)}>{inline(node.content)}</Tag>;
    }
    case 'bulletList':
      return <ul key={key}>{node.content?.map((item, i) => <li key={i}>{blocks(item.content)}</li>)}</ul>;
    case 'orderedList':
      return <ol key={key} start={typeof node.attrs?.start === 'number' ? node.attrs.start : undefined}>
        {node.content?.map((item, i) => <li key={i}>{blocks(item.content)}</li>)}
      </ol>;
    case 'blockquote':
      return <blockquote key={key}>{blocks(node.content)}</blockquote>;
    case 'codeBlock':
      return <pre key={key}><code>{node.content?.map((t) => t.text).join('')}</code></pre>;
    case 'horizontalRule':
      return <hr key={key} />;
    case 'image': {
      const src = typeof node.attrs?.src === 'string' ? node.attrs.src : null;
      if (!src) return null;
      const width = node.attrs?.width === 'wide' || node.attrs?.width === 'full' ? node.attrs.width : 'normal';
      const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption : null;
      return (
        <figure key={key} className={classes.figure} data-width={width} data-motion="reveal">
          <img src={src} alt={typeof node.attrs?.alt === 'string' ? node.attrs.alt : ''} loading="lazy" decoding="async"
            width={typeof node.attrs?.naturalWidth === 'number' ? node.attrs.naturalWidth : undefined}
            height={typeof node.attrs?.naturalHeight === 'number' ? node.attrs.naturalHeight : undefined} />
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      );
    }
    case 'youtube': {
      const id = youtubeId(node.attrs?.src);
      if (!id) return null;
      return (
        <figure key={key} className={classes.video} data-width="wide">
          <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title="Video YouTube" loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin" />
        </figure>
      );
    }
    default:
      return null;
  }
}

function blocks(nodes: PostNode[] | undefined): ReactNode {
  return nodes?.map(block);
}

/** Hiển thị nội dung bài (JSON trình soạn thảo) thành phần tử React — không dùng HTML thô. */
export function PostContent({ doc, className }: { doc: PostNode; className?: string }) {
  return <div className={[classes.prose, className].filter(Boolean).join(' ')}>{blocks(doc.content)}</div>;
}
