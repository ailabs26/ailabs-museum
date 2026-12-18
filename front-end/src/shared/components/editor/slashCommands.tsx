import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { Extension, type Editor, type Range } from '@tiptap/core';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import { computePosition, flip, offset, shift } from '@floating-ui/dom';
import {
  IconBlockquote, IconBrandYoutube, IconCode, IconH2, IconH3, IconH4, IconList, IconListNumbers,
  IconPhoto, IconSeparatorHorizontal, IconTextSize,
} from '@tabler/icons-react';
import classes from './BlockEditor.module.css';

export interface SlashItem {
  title: string;
  hint: string;
  keywords: string;
  icon: typeof IconPhoto;
  run: (editor: Editor, range: Range) => void;
}

/** Hành động cần UI ngoài (chọn file ảnh, nhập link YouTube) do BlockEditor cung cấp. */
export interface SlashActions {
  pickImage: () => void;
  embedVideo: () => void;
}

export function slashItems(actions: SlashActions): SlashItem[] {
  return [
    { title: 'Đoạn văn', hint: 'Chữ thường', keywords: 'paragraph text doan van', icon: IconTextSize,
      run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run() },
    { title: 'Tiêu đề lớn', hint: 'Mục chính', keywords: 'heading h2 tieu de', icon: IconH2,
      run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run() },
    { title: 'Tiêu đề vừa', hint: 'Mục con', keywords: 'heading h3 tieu de', icon: IconH3,
      run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run() },
    { title: 'Tiêu đề nhỏ', hint: 'Mục nhỏ', keywords: 'heading h4 tieu de', icon: IconH4,
      run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 4 }).run() },
    { title: 'Ảnh', hint: 'Tải ảnh lên hoặc kéo thả vào bài', keywords: 'image photo anh hinh', icon: IconPhoto,
      run: (e, r) => { e.chain().focus().deleteRange(r).run(); actions.pickImage(); } },
    { title: 'Video YouTube', hint: 'Dán đường link video', keywords: 'youtube video embed', icon: IconBrandYoutube,
      run: (e, r) => { e.chain().focus().deleteRange(r).run(); actions.embedVideo(); } },
    { title: 'Danh sách', hint: 'Gạch đầu dòng', keywords: 'bullet list danh sach', icon: IconList,
      run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
    { title: 'Danh sách đánh số', hint: '1, 2, 3…', keywords: 'ordered number list so', icon: IconListNumbers,
      run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
    { title: 'Trích dẫn', hint: 'Câu nói nổi bật', keywords: 'quote blockquote trich dan', icon: IconBlockquote,
      run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
    { title: 'Khối mã', hint: 'Đoạn code', keywords: 'code block ma', icon: IconCode,
      run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run() },
    { title: 'Đường phân cách', hint: 'Ngắt đoạn', keywords: 'divider hr separator phan cach', icon: IconSeparatorHorizontal,
      run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
  ];
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

interface MenuHandle { onKeyDown: (props: SuggestionKeyDownProps) => boolean }

const SlashMenu = forwardRef<MenuHandle, SuggestionProps<SlashItem, SlashItem>>(function SlashMenu({ items, command }, ref) {
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [items]);
  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (!items.length) return false;
      if (event.key === 'ArrowDown') { setActive((i) => (i + 1) % items.length); return true; }
      if (event.key === 'ArrowUp') { setActive((i) => (i - 1 + items.length) % items.length); return true; }
      if (event.key === 'Enter') { command(items[active]); return true; }
      return false;
    },
  }), [items, active, command]);

  if (!items.length) return <div className={classes.slash}><p className={classes.slashEmpty}>Không có khối phù hợp</p></div>;
  return (
    <div className={classes.slash} role="listbox" aria-label="Chèn khối">
      {items.map((item, i) => (
        <button key={item.title} type="button" role="option" aria-selected={i === active} data-active={i === active || undefined}
          onMouseEnter={() => setActive(i)} onMouseDown={(event) => { event.preventDefault(); command(item); }}>
          <span className={classes.slashIcon}><item.icon size={18} stroke={1.5} /></span>
          <span><strong>{item.title}</strong><small>{item.hint}</small></span>
        </button>
      ))}
    </div>
  );
});

/** Gõ "/" ở đầu dòng (hoặc sau khoảng trắng) để mở menu chèn khối. */
export function SlashCommands(getItems: () => SlashItem[]) {
  return Extension.create({
    name: 'slashCommands',
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashItem, SlashItem>({
          editor: this.editor,
          char: '/',
          allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
          items: ({ query }) => {
            const q = fold(query.trim());
            return getItems().filter((item) => !q || fold(`${item.title} ${item.keywords}`).includes(q)).slice(0, 11);
          },
          command: ({ editor, range, props }) => props.run(editor, range),
          render: () => {
            let renderer: ReactRenderer<MenuHandle, SuggestionProps<SlashItem, SlashItem>> | null = null;
            const place = (props: SuggestionProps<SlashItem, SlashItem>) => {
              const el = renderer?.element as HTMLElement | undefined;
              const rect = props.clientRect?.();
              if (!el || !rect) return;
              void computePosition({ getBoundingClientRect: () => rect }, el, {
                placement: 'bottom-start', strategy: 'fixed', middleware: [offset(8), flip(), shift({ padding: 8 })],
              }).then(({ x, y }) => Object.assign(el.style, { left: `${x}px`, top: `${y}px` }));
            };
            return {
              onStart: (props) => {
                renderer = new ReactRenderer(SlashMenu, { props, editor: props.editor });
                const el = renderer.element as HTMLElement;
                el.style.position = 'fixed';
                el.style.zIndex = '400';
                document.body.appendChild(el);
                place(props);
              },
              onUpdate: (props) => { renderer?.updateProps(props); place(props); },
              onKeyDown: (props) => {
                if (props.event.key === 'Escape') { renderer?.destroy(); renderer?.element.remove(); renderer = null; return true; }
                return renderer?.ref?.onKeyDown(props) ?? false;
              },
              onExit: () => { renderer?.element.remove(); renderer?.destroy(); renderer = null; },
            };
          },
        }),
      ];
    },
  });
}
