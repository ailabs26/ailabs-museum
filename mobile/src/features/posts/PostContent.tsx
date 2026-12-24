import { useRouter } from 'expo-router';
import { Fragment, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type TextStyle } from 'react-native';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme, type CatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { ImageViewerModal } from '@/features/catalogue/ImageViewerModal';
import type { PostNode } from './postsApi';
import { safeHref, toAppHref, youtubeId } from './postLinks';

type Zoomed = { uri: string; alt: string };
type RenderContext = {
  theme: CatalogueTheme;
  scale: number;
  width: number;
  zoomLabel: string;
  openLink: (href: string) => void;
  zoom: (image: Zoomed) => void;
};

const alignOf = (node: PostNode): TextStyle | undefined => {
  const value = node.attrs?.textAlign;
  return value === 'center' || value === 'right' || value === 'justify' ? { textAlign: value } : undefined;
};
const stringOf = (value: unknown) => (typeof value === 'string' ? value : '');
const sizeOf = (value: unknown) => (typeof value === 'number' && value > 0 ? value : undefined);

function inline(nodes: PostNode[] | undefined, context: RenderContext): ReactNode {
  return nodes?.map((node, index) => {
    if (node.type === 'hardBreak') return <Fragment key={index}>{'\n'}</Fragment>;
    if (node.type !== 'text') return null;
    const { theme } = context;
    const marks = new Set(node.marks?.map((mark) => mark.type));
    const href = safeHref(node.marks?.find((mark) => mark.type === 'link')?.attrs?.href);
    const decoration = [marks.has('underline') || href ? 'underline' : '', marks.has('strike') ? 'line-through' : '']
      .filter(Boolean).join(' ') as TextStyle['textDecorationLine'];
    return (
      <Text key={index} accessibilityRole={href ? 'link' : undefined} onPress={href ? () => context.openLink(href) : undefined}
        style={[
          marks.has('bold') && theme.type.bold,
          marks.has('italic') && { fontStyle: 'italic' },
          marks.has('code') && [styles.code, { backgroundColor: theme.sand }],
          marks.has('highlight') && { backgroundColor: theme.bronzeSoft },
          decoration ? { textDecorationLine: decoration } : null,
          href ? { color: theme.accent } : null,
        ]}>
        {node.text}
      </Text>
    );
  });
}

function Block({ node, context }: { node: PostNode; context: RenderContext }): ReactNode {
  const { theme, scale } = context;
  const color = { color: theme.ink };
  switch (node.type) {
    case 'paragraph':
      return <Text selectable style={[theme.type.body, { fontSize: 17 * scale, lineHeight: 29 * scale }, color, alignOf(node)]}>{inline(node.content, context)}</Text>;
    case 'heading': {
      const size = node.attrs?.level === 4 ? 19 : node.attrs?.level === 3 ? 22 : 27;
      return (
        <Text accessibilityRole="header" style={[theme.type.heading, styles.heading, color, { fontSize: size * scale, lineHeight: size * 1.28 * scale }, alignOf(node)]}>
          {inline(node.content, context)}
        </Text>
      );
    }
    case 'bulletList':
    case 'orderedList': {
      const start = sizeOf(node.attrs?.start) ?? 1;
      return (
        <View style={styles.list}>
          {node.content?.map((item, index) => (
            <View key={index} style={styles.item}>
              <Text style={[theme.type.medium, styles.marker, { color: theme.bronzeText, fontSize: 16 * scale, lineHeight: 29 * scale }]}>
                {node.type === 'orderedList' ? `${start + index}.` : '•'}
              </Text>
              <View style={styles.itemBody}><Blocks nodes={item.content} context={context} /></View>
            </View>
          ))}
        </View>
      );
    }
    case 'blockquote':
      return <View style={[styles.quote, { borderLeftColor: theme.bronze }]}><Blocks nodes={node.content} context={context} /></View>;
    case 'codeBlock':
      return (
        <ScrollView horizontal style={{ backgroundColor: theme.sand }} contentContainerStyle={styles.pre}>
          <Text selectable style={[styles.code, color]}>{node.content?.map((child) => child.text).join('')}</Text>
        </ScrollView>
      );
    case 'horizontalRule':
      return <View style={[styles.rule, { backgroundColor: theme.border }]} />;
    case 'image':
      return <PostImage node={node} context={context} />;
    case 'youtube': {
      const id = youtubeId(node.attrs?.src);
      return id ? <PostVideo id={id} context={context} /> : null;
    }
    default:
      return null;
  }
}

function PostImage({ node, context }: { node: PostNode; context: RenderContext }) {
  const { theme } = context;
  const uri = stringOf(node.attrs?.src);
  if (!/^https?:\/\//i.test(uri)) return null;
  const alt = stringOf(node.attrs?.alt);
  const caption = stringOf(node.attrs?.caption);
  const width = sizeOf(node.attrs?.naturalWidth);
  const height = sizeOf(node.attrs?.naturalHeight);
  const full = node.attrs?.width === 'wide' || node.attrs?.width === 'full';
  return (
    <View style={[styles.figure, full && styles.bleed]}>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={alt ? `${context.zoomLabel}: ${alt}` : context.zoomLabel}
        onPress={() => context.zoom({ uri, alt: alt || caption })}>
        <MuseumImage image={{ url: uri }} layoutWidth={context.width} contentFit={width && height ? 'cover' : 'contain'}
          style={{ width: '100%', aspectRatio: width && height ? width / height : 4 / 3 }} />
      </Pressable>
      {caption ? <Text style={[theme.type.body, styles.caption, full && styles.captionInset, { color: theme.muted }]}>{caption}</Text> : null}
    </View>
  );
}

/** Không nhúng trình phát (cần WebView): hiện ảnh bìa và mở video trong ứng dụng YouTube hoặc trình duyệt. */
function PostVideo({ id, context }: { id: string; context: RenderContext }) {
  const t = useT();
  const label = t('ui.mobile.posts.watch-video', 'Xem video trên YouTube');
  return (
    <Pressable testID="post-video" accessibilityRole="link" accessibilityLabel={label}
      onPress={() => context.openLink(`https://www.youtube.com/watch?v=${id}`)} style={[styles.figure, styles.bleed]}>
      <MuseumImage image={{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }} layoutWidth={context.width} style={styles.video} />
      <View style={[StyleSheet.absoluteFill, styles.videoOverlay]}>
        <View style={[styles.play, { backgroundColor: context.theme.champagne }]}>
          <VisitorIcon name="logo-youtube" color={context.theme.onChampagne} size={20} />
          <Text style={[context.theme.type.label, styles.playText, { color: context.theme.onChampagne }]}>{label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function Blocks({ nodes, context }: { nodes?: PostNode[]; context: RenderContext }) {
  return <>{nodes?.map((node, index) => <Block key={index} node={node} context={context} />)}</>;
}

/** Nội dung bài viết dựng bằng component native từ JSON của trình soạn thảo; không dùng HTML thô. */
export function PostContent({ doc, scale = 1 }: { doc: PostNode; scale?: number }) {
  const t = useT();
  const theme = useCatalogueTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [zoomed, setZoomed] = useState<Zoomed | null>(null);
  const openLink = (href: string) => {
    if (href.startsWith('/')) {
      const target = toAppHref(href);
      if (target) router.push(target);
      return;
    }
    void Linking.openURL(href).catch(() => undefined);
  };
  const context: RenderContext = {
    theme, scale, width: Math.min(width, 700), openLink, zoom: setZoomed, zoomLabel: t('ui.posts.zoom-image', 'Phóng to ảnh'),
  };
  return (
    <View style={styles.body}>
      <Blocks nodes={doc.content} context={context} />
      <ImageViewerModal visible={Boolean(zoomed)} uri={zoomed?.uri ?? ''}
        alt={zoomed?.alt || t('ui.posts.zoomed-image', 'Ảnh phóng to')} onClose={() => setZoomed(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  heading: { marginTop: 12, letterSpacing: -0.4 },
  list: { gap: 8 },
  item: { flexDirection: 'row', gap: 10 },
  marker: { minWidth: 18, textAlign: 'right' },
  itemBody: { flex: 1, gap: 8 },
  quote: { borderLeftWidth: 2, paddingLeft: 18, gap: 12 },
  pre: { padding: 16 },
  code: { fontFamily: 'monospace', fontSize: 14, lineHeight: 22 },
  rule: { height: 1, width: 64, alignSelf: 'center', marginVertical: 8 },
  figure: { gap: 8 },
  bleed: { marginHorizontal: -20 },
  caption: { fontSize: 13, lineHeight: 19 },
  captionInset: { paddingHorizontal: 20 },
  video: { width: '100%', aspectRatio: 16 / 9 },
  videoOverlay: { alignItems: 'center', justifyContent: 'center' },
  play: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 16, minHeight: 44 },
  playText: { fontSize: 14, lineHeight: 20 },
});
