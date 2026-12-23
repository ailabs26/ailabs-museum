
import { getSearchStatus } from './searchStatus';

const pending = { isPending: true, isError: false };
const error = { isPending: false, isError: true };
const cached = { ...error, data: { pages: [{ items: ['exhibit'] }] } };
const input = { raw: 'Gốm', committed: 'Gốm', isRestoring: false, online: true, query: pending };

it.each([
  ['idle', { raw: ' ' }],
  ['debouncing', { committed: 'Trống', query: cached }],
  ['loading', { isRestoring: true, online: false }],
  ['offline', { online: false, query: error }],
  ['loading', {}],
  ['error', { query: error }],
  ['empty', { query: { isPending: false, isError: false, data: { pages: [{ items: [] }] } } }],
  ['ready', { online: false, query: cached }],
  ['ready', { query: cached }],
] as const)('reports %s without displaying stale results for a different keyword', (expected, props) => {
  expect(getSearchStatus({ ...input, ...props })).toBe(expected);
});
