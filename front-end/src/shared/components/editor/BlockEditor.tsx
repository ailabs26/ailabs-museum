import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Youtube from '@tiptap/extension-youtube';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { Button, Group, Modal, Stack, TextInput } from '@mantine/core';
import {
  IconAlignCenter, IconAlignLeft, IconAlignRight, IconArrowBackUp, IconArrowForwardUp, IconBlockquote, IconBold,
  IconBrandYoutube, IconCode, IconH2, IconH3, IconHighlight, IconItalic, IconLink, IconLinkOff, IconList,
  IconListNumbers, IconPhoto, IconSeparatorHorizontal, IconStrikethrough, IconUnderline,
} from '@tabler/icons-react';
import type { PostDoc } from '@/services/posts.service';
import { PostImage, insertImages, type ImageUploader } from './PostImage';
import { SlashCommands, slashItems } from './slashCommands';
import classes from './BlockEditor.module.css';

export interface BlockEditorProps {
  /** Nội dung ban đầu; đổi bài → đổi `key` của BlockEditor để dựng lại. */
  initialContent: PostDoc;
  onChange: (doc: PostDoc) => void;
  upload: ImageUploader;
  onError: (message: string) => void;
  editable?: boolean;
}

type Prompt = { kind: 'link'; value: string } | { kind: 'youtube'; value: string } | null;

function normalizeHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function Tool({ label, active, disabled, onClick, children }: {
  label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" className={classes.tool} title={label} aria-label={label} aria-pressed={active ?? undefined}
      data-active={active || undefined} disabled={disabled}
      onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
      {children}
    </button>
  );
}

/** Trạng thái nút (đang đậm, đang là H2…) — chỉ render lại khi các giá trị này đổi. */
function useMarks(editor: Editor | null) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? {
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'),
      strike: e.isActive('strike'), code: e.isActive('code'), highlight: e.isActive('highlight'), link: e.isActive('link'),
      h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }),
      bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), quote: e.isActive('blockquote'),
      center: e.isActive({ textAlign: 'center' }), right: e.isActive({ textAlign: 'right' }),
      undo: e.can().undo(), redo: e.can().redo(),
      words: (e.storage as { characterCount?: { words: () => number } }).characterCount?.words() ?? 0,
    } : null),
  });
}

/**
 * Trình soạn thảo khối kiểu WordPress: gõ "/" để chèn khối, bôi đen để định dạng, kéo thả/dán ảnh vào
 * bất kỳ đâu (tải lên thư viện media, chỉ lưu mediaId), kéo ảnh để đổi chỗ, nhúng YouTube.
 */
export function BlockEditor({ initialContent, onChange, upload, onError, editable = true }: BlockEditorProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState<Prompt>(null);
  const callbacks = useRef({ onChange, upload, onError });
  callbacks.current = { onChange, upload, onError };
  const editorRef = useRef<Editor | null>(null);

  const extensions = useMemo(() => [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['http', 'https', 'mailto'] },
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right'] }),
    Highlight,
    PostImage,
    Youtube.configure({ nocookie: true, modestBranding: true, controls: true, width: 0, height: 0 }),
    CharacterCount,
    Placeholder.configure({
      includeChildren: false,
      placeholder: ({ node, pos }) => (node.type.name === 'heading' ? 'Tiêu đề mục'
        : pos === 0 ? 'Bắt đầu viết… gõ "/" để chèn ảnh, video, tiêu đề' : 'Gõ "/" để chèn khối'),
    }),
    SlashCommands(() => slashItems({ pickImage: () => fileInput.current?.click(), embedVideo: () => setPrompt({ kind: 'youtube', value: '' }) })),
  ], []);

  const editor = useEditor({
    extensions,
    content: initialContent,
    editable,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: classes.content, 'aria-label': 'Nội dung bài viết', spellcheck: 'true' },
      handleDrop: (view, event, _slice, moved) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        if (moved || !files.length || !editorRef.current) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        insertImages(editorRef.current, files, callbacks.current.upload, callbacks.current.onError, pos);
        return true;
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        if (!files.length || !editorRef.current) return false;
        event.preventDefault();
        insertImages(editorRef.current, files, callbacks.current.upload, callbacks.current.onError);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => callbacks.current.onChange(e.getJSON() as PostDoc),
  });
  editorRef.current = editor;
  const s = useMarks(editor);

  // emitUpdate = false: chỉ khóa/mở khóa, nội dung không đổi. Mặc định TipTap phát `update` ở đây, làm trang soạn bài
  // tưởng bài vừa bị sửa (báo "Bài vừa thay đổi trong khi lưu" và tự lưu thêm) mỗi khi khóa trình soạn lúc xuất bản.
  useEffect(() => { editor?.setEditable(editable, false); }, [editor, editable]);

  if (!editor) return null;

  const openLink = () => setPrompt({ kind: 'link', value: (editor.getAttributes('link').href as string | undefined) ?? '' });
  const submitPrompt = () => {
    if (!prompt) return;
    if (prompt.kind === 'link') {
      const href = normalizeHref(prompt.value);
      if (!prompt.value.trim()) editor.chain().focus().extendMarkRange('link').unsetLink().run();
      else if (!href) return onError('Link chỉ nhận http(s), mailto hoặc đường dẫn trong trang');
      else editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    } else {
      if (!editor.chain().focus().setYoutubeVideo({ src: prompt.value.trim() }).run()) {
        return onError('Link YouTube không hợp lệ');
      }
    }
    setPrompt(null);
  };

  const c = () => editor.chain().focus();
  return (
    <div className={classes.shell} data-editable={editable || undefined}>
      {editable && (
        <div className={classes.toolbar} role="toolbar" aria-label="Định dạng">
          <Tool label="Hoàn tác (Ctrl+Z)" disabled={!s?.undo} onClick={() => c().undo().run()}><IconArrowBackUp size={18} stroke={1.5} /></Tool>
          <Tool label="Làm lại (Ctrl+Shift+Z)" disabled={!s?.redo} onClick={() => c().redo().run()}><IconArrowForwardUp size={18} stroke={1.5} /></Tool>
          <span className={classes.toolSep} />
          <Tool label="Tiêu đề lớn" active={s?.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}><IconH2 size={18} stroke={1.5} /></Tool>
          <Tool label="Tiêu đề vừa" active={s?.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}><IconH3 size={18} stroke={1.5} /></Tool>
          <span className={classes.toolSep} />
          <Tool label="Đậm (Ctrl+B)" active={s?.bold} onClick={() => c().toggleBold().run()}><IconBold size={18} stroke={1.5} /></Tool>
          <Tool label="Nghiêng (Ctrl+I)" active={s?.italic} onClick={() => c().toggleItalic().run()}><IconItalic size={18} stroke={1.5} /></Tool>
          <Tool label="Gạch chân (Ctrl+U)" active={s?.underline} onClick={() => c().toggleUnderline().run()}><IconUnderline size={18} stroke={1.5} /></Tool>
          <Tool label="Đánh dấu" active={s?.highlight} onClick={() => c().toggleHighlight().run()}><IconHighlight size={18} stroke={1.5} /></Tool>
          <Tool label="Chèn link" active={s?.link} onClick={openLink}><IconLink size={18} stroke={1.5} /></Tool>
          <span className={classes.toolSep} />
          <Tool label="Căn trái" active={!s?.center && !s?.right} onClick={() => c().setTextAlign('left').run()}><IconAlignLeft size={18} stroke={1.5} /></Tool>
          <Tool label="Căn giữa" active={s?.center} onClick={() => c().setTextAlign('center').run()}><IconAlignCenter size={18} stroke={1.5} /></Tool>
          <Tool label="Căn phải" active={s?.right} onClick={() => c().setTextAlign('right').run()}><IconAlignRight size={18} stroke={1.5} /></Tool>
          <span className={classes.toolSep} />
          <Tool label="Danh sách" active={s?.bullet} onClick={() => c().toggleBulletList().run()}><IconList size={18} stroke={1.5} /></Tool>
          <Tool label="Danh sách đánh số" active={s?.ordered} onClick={() => c().toggleOrderedList().run()}><IconListNumbers size={18} stroke={1.5} /></Tool>
          <Tool label="Trích dẫn" active={s?.quote} onClick={() => c().toggleBlockquote().run()}><IconBlockquote size={18} stroke={1.5} /></Tool>
          <Tool label="Đường phân cách" onClick={() => c().setHorizontalRule().run()}><IconSeparatorHorizontal size={18} stroke={1.5} /></Tool>
          <span className={classes.toolSep} />
          <Tool label="Chèn ảnh" onClick={() => fileInput.current?.click()}><IconPhoto size={18} stroke={1.5} /></Tool>
          <Tool label="Nhúng video YouTube" onClick={() => setPrompt({ kind: 'youtube', value: '' })}><IconBrandYoutube size={18} stroke={1.5} /></Tool>
          <span className={classes.words} aria-live="polite">{s?.words ?? 0} chữ</span>
        </div>
      )}

      <BubbleMenu editor={editor} className={classes.bubble}
        shouldShow={({ editor: e, state }) => e.isEditable && !state.selection.empty && !e.isActive('image') && !e.isActive('youtube') && !e.isActive('codeBlock')}>
        <Tool label="Đậm" active={s?.bold} onClick={() => c().toggleBold().run()}><IconBold size={16} stroke={1.7} /></Tool>
        <Tool label="Nghiêng" active={s?.italic} onClick={() => c().toggleItalic().run()}><IconItalic size={16} stroke={1.7} /></Tool>
        <Tool label="Gạch chân" active={s?.underline} onClick={() => c().toggleUnderline().run()}><IconUnderline size={16} stroke={1.7} /></Tool>
        <Tool label="Gạch ngang" active={s?.strike} onClick={() => c().toggleStrike().run()}><IconStrikethrough size={16} stroke={1.7} /></Tool>
        <Tool label="Đánh dấu" active={s?.highlight} onClick={() => c().toggleHighlight().run()}><IconHighlight size={16} stroke={1.7} /></Tool>
        <Tool label="Mã" active={s?.code} onClick={() => c().toggleCode().run()}><IconCode size={16} stroke={1.7} /></Tool>
        <span className={classes.toolSep} />
        <Tool label="Chèn link" active={s?.link} onClick={openLink}><IconLink size={16} stroke={1.7} /></Tool>
        {s?.link && <Tool label="Bỏ link" onClick={() => c().extendMarkRange('link').unsetLink().run()}><IconLinkOff size={16} stroke={1.7} /></Tool>}
      </BubbleMenu>

      <EditorContent editor={editor} />

      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple hidden
        onChange={(event) => {
          insertImages(editor, Array.from(event.currentTarget.files ?? []), upload, onError);
          event.currentTarget.value = '';
        }} />

      <Modal opened={prompt !== null} onClose={() => setPrompt(null)} centered size="sm"
        title={prompt?.kind === 'youtube' ? 'Nhúng video YouTube' : 'Chèn link'}>
        <form onSubmit={(event) => { event.preventDefault(); submitPrompt(); }}>
          <Stack gap="md">
            <TextInput data-autofocus value={prompt?.value ?? ''}
              onChange={(event) => { const value = event.currentTarget.value; setPrompt((p) => (p ? { ...p, value } : p)); }}
              placeholder={prompt?.kind === 'youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://… hoặc /collection'}
              description={prompt?.kind === 'link' ? 'Để trống rồi bấm Lưu để bỏ link' : undefined} />
            <Group justify="flex-end" gap="xs">
              <Button variant="default" onClick={() => setPrompt(null)}>Hủy</Button>
              <Button type="submit">{prompt?.kind === 'youtube' ? 'Nhúng' : 'Lưu'}</Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </div>
  );
}
