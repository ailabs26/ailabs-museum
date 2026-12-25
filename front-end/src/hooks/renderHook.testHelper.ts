import { act, createElement, Fragment, type ComponentType, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';

/**
 * Chạy hook bằng react-dom thật trong môi trường `node` của Vitest (dự án không dùng jsdom). Component thử không
 * sinh thẻ HTML nào nên chỉ cần `window`/`document` là EventTarget với vài thuộc tính mà hook đọc.
 */
type Wrapper = ComponentType<{ children?: ReactNode }>;
const mounted = new Set<Root>();

export function installDom() {
  const storage = new Map<string, string>();
  const document = Object.assign(new EventTarget(), {
    nodeType: 9, nodeName: '#document', hidden: false, title: '', activeElement: null as unknown, body: null,
    documentElement: { lang: '' }, fullscreenElement: null as unknown,
  });
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
  };
  const window = Object.assign(new EventTarget(), {
    document, localStorage, HTMLIFrameElement: class {}, scrollX: 0, scrollY: 0, innerWidth: 1280, innerHeight: 800,
    location: { href: 'http://localhost/' }, scrollTo: vi.fn(),
  });
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', document);
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  return { window, document, storage };
}

export function renderHook<Props, Result>(useHook: (props: Props) => Result, options: { props: Props; wrapper?: Wrapper }) {
  const result = { current: undefined as Result };
  function Probe({ value }: { value: Props }) {
    result.current = useHook(value);
    return null;
  }
  const container = Object.assign(new EventTarget(), {
    nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', textContent: '',
    ownerDocument: globalThis.document,
  });
  const root = createRoot(container as unknown as HTMLElement);
  mounted.add(root);
  const rerender = (props: Props) => act(() => {
    root.render(createElement(options.wrapper ?? Fragment, null, createElement(Probe, { value: props })));
  });
  rerender(options.props);
  return { result, rerender, unmount: () => { mounted.delete(root); act(() => root.unmount()); } };
}

/** Cho các promise/timer 0 ms đang chờ chạy hết một nhịp. */
export async function settle() {
  await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 1); }); });
}

/** Chờ điều kiện đúng, cho React và react-query xử lý xong từng nhịp; quá hạn thì báo lỗi. */
export async function waitUntil(condition: () => boolean, label = 'điều kiện') {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (condition()) return;
    await settle();
  }
  throw new Error(`Hết thời gian chờ: ${label}`);
}

export function cleanupHooks() {
  for (const root of mounted) act(() => root.unmount());
  mounted.clear();
  vi.unstubAllGlobals();
}
