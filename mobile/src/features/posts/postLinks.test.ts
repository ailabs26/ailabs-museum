import { safeHref, toAppHref, youtubeId } from './postLinks';

const ID = '71fa8b1e-c99c-40d7-a9c7-cec547e33555';

it.each([
  ['/posts/a', '/posts/a'], ['https://x.test/a', 'https://x.test/a'], ['mailto:a@x.test', 'mailto:a@x.test'],
  ['//evil.test', null], ['/\\evil.test', null], ['javascript:alert(1)', null], ['intent://x', null], [3, null],
])('filters link %s', (value, expected) => expect(safeHref(value)).toBe(expected));

it('maps web paths to app screens', () => {
  expect(toAppHref(`/collection/gom-co/exhibits/${ID}`)).toEqual({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: ID, slug: 'gom-co' } });
  expect(toAppHref(`/e/${ID}`)).toEqual({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: ID } });
  expect(toAppHref('/posts/trong-dong?utm=1#x')).toEqual({ pathname: '/posts/[slug]', params: { slug: 'trong-dong' } });
  expect(toAppHref('/collection?room=gom-co')).toEqual({ pathname: '/catalogue/[slug]', params: { slug: 'gom-co' } });
  expect(toAppHref('/collection')).toBe('/collection');
  expect(toAppHref('/tour')).toBe('/tour');
  expect(toAppHref('/')).toBe('/');
  expect(toAppHref('/admin/users')).toBeNull();
  expect(toAppHref('/posts/%2e%2e')).toBeNull();
});

it.each([
  ['https://youtu.be/dQw4w9WgXcQ?t=3', 'dQw4w9WgXcQ'], ['https://www.youtube.com/watch?a=1&v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'], ['https://m.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ['https://evil.test/watch?v=dQw4w9WgXcQ', null], ['https://youtube.com/watch?v=short', null], [null, null],
])('reads the video id from %s', (value, expected) => expect(youtubeId(value)).toBe(expected));
