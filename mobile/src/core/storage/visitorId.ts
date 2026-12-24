import { createPersistedStore } from './persistedStore';

const FORMAT = /^[A-Za-z0-9-]{16,64}$/;

/** Mã ẩn danh của máy này, chỉ để mỗi khách tim một bài một lần. Không gắn với tài khoản hay phần cứng. */
export const visitorIdStore = createPersistedStore<string>('aura:visitor:id:v1', '', (value) =>
  typeof value === 'string' && FORMAT.test(value) ? value : '');

function createId(): string {
  const part = () => Math.random().toString(36).slice(2, 12).padEnd(10, '0');
  return `m-${Date.now().toString(36)}-${part()}-${part()}`;
}

export async function getVisitorId(): Promise<string> {
  await visitorIdStore.hydrate();
  if (!visitorIdStore.get()) await visitorIdStore.update((current) => current || createId());
  return visitorIdStore.get();
}
