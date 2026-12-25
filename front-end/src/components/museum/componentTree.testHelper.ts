import { act, createElement, isValidElement, type ComponentType, type MutableRefObject, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { PublicLocaleContext, PublicLocaleProvider } from '@/contexts/PublicLocaleContext';
import { renderHook } from '@/hooks/renderHook.testHelper';
import type { MuseumDisplay } from '@/interfaces/museumScene';

/**
 * Môi trường test không có DOM thật nên không bấm được vào thẻ HTML. Thay vào đó chạy component như một hook (state,
 * effect và ref đều thật) rồi tìm nút theo tên khách nghe/nhìn thấy trong cây phần tử nó trả về và gọi sự kiện của nút.
 * Component con không được mở ra: test của nó nằm ở file riêng.
 */
type Props = Record<string, unknown> & { children?: ReactNode };
export type TreeElement = ReactElement<Props> & { ref?: unknown };

/** createPortal trả về vật chứa có `children`, không phải phần tử React. */
const portalChildren = (node: unknown) => node && typeof node === 'object' && 'containerInfo' in node ? (node as { children?: unknown }).children : undefined;

function walk(node: unknown, visit: (element: TreeElement) => void): void {
  if (Array.isArray(node)) { node.forEach((item) => walk(item, visit)); return; }
  const inPortal = portalChildren(node);
  if (inPortal) { walk(inPortal, visit); return; }
  if (!isValidElement(node)) return;
  const element = node as TreeElement;
  visit(element);
  for (const slot of ['children', 'leftSection', 'rightSection']) walk(element.props[slot], visit);
}

function textOf(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(isValidElement(node) ? (node as TreeElement).props.children : portalChildren(node) ?? '');
}

const nameOf = (element: TreeElement) => (element.props['aria-label'] as string | undefined) ?? textOf(element);

/** Sự kiện giả: ghi lại preventDefault/stopPropagation, còn lại lấy theo từng test. */
export function fakeEvent<Extra extends object>(extra?: Extra) {
  return { preventDefault: vi.fn(), stopPropagation: vi.fn(), ...extra } as Extra & {
    preventDefault: ReturnType<typeof vi.fn>; stopPropagation: ReturnType<typeof vi.fn>;
  };
}

const Localized = ({ children }: { children?: ReactNode }) => createElement(PublicLocaleProvider, null, children);

/**
 * `refs`: trả về phần tử DOM giả cho thẻ có `ref` (vd. ô nhập để kiểm focus). Gắn ngay lúc render, trước khi effect
 * chạy, đúng thứ tự như trình duyệt.
 */
export function mountComponent<P extends object>(component: (props: P) => ReactNode, props: NoInfer<P>, refs?: (element: TreeElement) => unknown) {
  const view = renderHook((current: P) => {
    const tree = component(current);
    if (refs) walk(tree, (element) => {
      const node = element.ref && refs(element);
      if (node) (element.ref as MutableRefObject<unknown>).current = node;
    });
    return tree;
  }, { props, wrapper: Localized });
  const all = (match: (element: TreeElement) => boolean) => {
    const found: TreeElement[] = [];
    walk(view.result.current, (element) => { if (match(element)) found.push(element); });
    return found;
  };
  const one = (match: (element: TreeElement) => boolean, label: string) => {
    const found = all(match);
    if (found.length !== 1) throw new Error(`Cần đúng một "${label}", thấy ${found.length}`);
    return found[0];
  };
  const isButton = (element: TreeElement) => typeof element.props.onClick === 'function';
  const button = (name: string) => one((element) => isButton(element) && nameOf(element) === name, name);
  return {
    ...view,
    all,
    one,
    button,
    buttons: () => all(isButton).map(nameOf),
    text: () => textOf(view.result.current),
    /** Gọi sự kiện của phần tử vừa tìm được, để React xử lý xong state và effect. */
    fire: (element: TreeElement, type: string, event: object = fakeEvent()) => {
      act(() => { (element.props[type] as (event: object) => void)(event); });
      return event;
    },
    /** Bấm như khách: nút bị khóa thì không có gì xảy ra. */
    click: (name: string, event: object = fakeEvent({ detail: 1, currentTarget: {} })) => {
      const target = button(name);
      if (!target.props.disabled) act(() => { (target.props.onClick as (event: object) => void)(event); });
    },
  };
}

/** HTML thật (Mantine và component con đều được mở ra) để kiểm nội dung và thuộc tính trợ năng. */
export function markup<P extends object>(component: ComponentType<P>, props: NoInfer<P>): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, createElement(MemoryRouter, null,
    createElement(PublicLocaleContext.Provider, { value: { locale: 'vi', setLocale: () => {}, storageError: null } }, createElement(component, props)))));
}

export function makeDisplay(id: string, extra: Partial<MuseumDisplay> = {}): MuseumDisplay {
  return { id, roomId: 'phong-1', title: `Hiện vật ${id}`, description: `Mô tả ${id}`, shape: 'cube', color: '#aabbcc', position: [0, 0, 0], ...extra };
}

/** Mô hình công khai tối thiểu; `checksum` phân biệt các tệp khác nhau. */
export const makeModel = (checksum: string) => ({ checksumSha256: checksum, url: `https://media.example.test/${checksum}.glb` }) as NonNullable<MuseumDisplay['model']>;

/** Bản `render` bên trong forwardRef, để chạy như một hàm component thường. */
export const forwarded = <P extends object>(component: unknown, ref: unknown = null) =>
  (props: P) => (component as { render: (props: P, ref: unknown) => ReactNode }).render(props, ref);
