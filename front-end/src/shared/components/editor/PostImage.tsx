import Image from '@tiptap/extension-image';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { IconArrowsHorizontal, IconColumns1, IconMaximize, IconTrash } from '@tabler/icons-react';
import type { Editor } from '@tiptap/core';
import classes from './BlockEditor.module.css';

export type ImageWidth = 'normal' | 'wide' | 'full';

const WIDTHS: { value: ImageWidth; label: string; icon: typeof IconColumns1 }[] = [
  { value: 'normal', label: 'Theo cột chữ', icon: IconColumns1 },
  { value: 'wide', label: 'Rộng', icon: IconArrowsHorizontal },
  { value: 'full', label: 'Tràn màn hình', icon: IconMaximize },
];

function ImageView({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
  const { src, alt, caption, width, uploading } = node.attrs as {
    src: string | null; alt: string | null; caption: string | null; width: ImageWidth; uploading: boolean;
  };
  return (
    <NodeViewWrapper as="figure" className={classes.figure} data-width={width} data-selected={selected || undefined}
      data-uploading={uploading || undefined} data-drag-handle="">
      {src && <img src={src} alt={alt ?? ''} draggable={false} />}
      {uploading && <span className={classes.uploading} role="status">Đang tải ảnh lên…</span>}
      {selected && !uploading && (
        <div className={classes.figureTools} contentEditable={false}>
          {WIDTHS.map(({ value, label, icon: Icon }) => (
            <button key={value} type="button" title={label} aria-label={label} aria-pressed={width === value}
              onClick={() => updateAttributes({ width: value })}><Icon size={16} stroke={1.6} /></button>
          ))}
          <span className={classes.toolSep} />
          <button type="button" title="Xóa ảnh" aria-label="Xóa ảnh" onClick={deleteNode}><IconTrash size={16} stroke={1.6} /></button>
        </div>
      )}
      <figcaption contentEditable={false}>
        <input className={classes.caption} value={caption ?? ''} placeholder="Thêm chú thích ảnh…" aria-label="Chú thích ảnh"
          onChange={(event) => updateAttributes({ caption: event.currentTarget.value || null })} />
        {selected && (
          <input className={classes.alt} value={alt ?? ''} placeholder="Mô tả ảnh cho người khiếm thị (alt)" aria-label="Văn bản thay thế"
            onChange={(event) => updateAttributes({ alt: event.currentTarget.value || null })} />
        )}
      </figcaption>
    </NodeViewWrapper>
  );
}

/** Ảnh của bài: chỉ `mediaId` được lưu; `src` là URL xem (blob khi đang tải lên, URL ký khi mở lại bài). */
export const PostImage = Image.extend({
  draggable: true,
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: { default: null },
      caption: { default: null },
      width: { default: 'normal' },
      uploading: { default: false, rendered: false },
      uploadId: { default: null, rendered: false },
      naturalWidth: { default: null, rendered: false },
      naturalHeight: { default: null, rendered: false },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
}).configure({ inline: false, allowBase64: false });

export interface UploadedImage { mediaId: string; src: string; width?: number | null; height?: number | null }
export type ImageUploader = (file: File) => Promise<UploadedImage>;

const ACCEPTED = /^image\/(jpeg|png|webp|gif|avif)$/;

/**
 * Chèn ảnh ngay (xem trước bằng blob URL), tải lên nền, rồi thay bằng `mediaId` + URL thật.
 * Lỗi tải lên → gỡ khối ảnh và báo lỗi. `pos` = vị trí thả (kéo thả); bỏ trống = vị trí con trỏ.
 */
export function insertImages(editor: Editor, files: File[], upload: ImageUploader, onError: (message: string) => void, pos?: number) {
  const images = files.filter((file) => ACCEPTED.test(file.type));
  if (!images.length) {
    if (files.length) onError('Chỉ nhận ảnh JPG, PNG, WebP, GIF hoặc AVIF');
    return;
  }
  let at = pos;
  for (const file of images) {
    const uploadId = crypto.randomUUID();
    const preview = URL.createObjectURL(file);
    const node = { type: 'image', attrs: { src: preview, alt: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), uploading: true, uploadId } };
    const chain = editor.chain().focus();
    if (at === undefined) chain.insertContent(node); else chain.insertContentAt(at, node);
    chain.run();
    at = undefined;
    upload(file)
      .then((result) => update(editor, uploadId, { mediaId: result.mediaId, src: result.src, naturalWidth: result.width ?? null, naturalHeight: result.height ?? null, uploading: false, uploadId: null }))
      .catch((error: unknown) => {
        update(editor, uploadId, null);
        onError(error instanceof Error ? error.message : 'Không tải được ảnh lên');
      })
      .finally(() => setTimeout(() => URL.revokeObjectURL(preview), 2000));
  }
}

/** Cập nhật (hoặc gỡ khi `attrs` = null) khối ảnh đang tải lên theo `uploadId`. */
function update(editor: Editor, uploadId: string, attrs: Record<string, unknown> | null) {
  if (editor.isDestroyed) return;
  const { state } = editor;
  let found: number | null = null;
  state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name === 'image' && node.attrs.uploadId === uploadId) found = pos;
    return true;
  });
  if (found === null) return;
  const tr = state.tr;
  if (attrs) {
    const node = state.doc.nodeAt(found)!;
    tr.setNodeMarkup(found, undefined, { ...node.attrs, ...attrs });
  } else {
    tr.delete(found, found + state.doc.nodeAt(found)!.nodeSize);
  }
  editor.view.dispatch(tr.setMeta('addToHistory', false));
}
