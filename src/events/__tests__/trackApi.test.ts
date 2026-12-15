import { supabase } from '@/lib/supabase';

import { listTracks, saveTracks, type EventTrack } from '../trackApi';

// A query builder that records every call and resolves to { data, error }.
type Call = { table: string; ops: [string, unknown[]][] };
let mockCalls: Call[] = [];
let mockResult: { data: unknown; error: unknown } = { data: null, error: null };
jest.mock('@/lib/supabase', () => {
  const builder = (table: string) => {
    const call: Call = { table, ops: [] };
    mockCalls.push(call);
    const q: Record<string, unknown> = {};
    for (const op of ['select', 'insert', 'update', 'delete', 'eq', 'in', 'order']) {
      q[op] = (...args: unknown[]) => {
        call.ops.push([op, args]);
        return q;
      };
    }
    q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(mockResult).then(resolve, reject);
    return q;
  };
  const bucket = { upload: jest.fn().mockResolvedValue({ error: null }), remove: jest.fn().mockResolvedValue({ error: null }) };
  return { supabase: { from: jest.fn(builder), storage: { from: jest.fn(() => bucket) } } };
});

const bucket = () => (supabase.storage.from as jest.Mock)('tracks') as { upload: jest.Mock; remove: jest.Mock };
const ops = (table: string) => mockCalls.filter((c) => c.table === table).map((c) => c.ops);

beforeEach(() => {
  mockCalls = [];
  mockResult = { data: null, error: null };
  jest.clearAllMocks();
  globalThis.fetch = jest.fn().mockResolvedValue({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }) as unknown as typeof fetch;
});

const saved: EventTrack[] = [
  { id: 't1', path: 'e1/pujada-aa.gpx', name: 'Pujada', position: 0 },
  { id: 't2', path: 'e1/baixada-bb.gpx', name: 'Baixada', position: 1 },
];

it('lists the tracks of an event in their order', async () => {
  mockResult = { data: saved, error: null };
  expect(await listTracks('e1')).toEqual(saved);
  expect(ops('event_tracks')[0]).toEqual([
    ['select', ['id, path, name, position']],
    ['eq', ['event_id', 'e1']],
    ['order', ['position']],
    ['order', ['created_at']],
  ]);
});

it('uploads a new GPX to its own file and adds it after the others', async () => {
  await saveTracks('e1', [...saved.map((t) => ({ key: t.id, id: t.id, path: t.path, name: t.name })), { key: 'n1', name: 'Variant', file: { uri: 'blob:x', name: 'Variant.gpx' } }], saved);
  const [path, , opts] = bucket().upload.mock.calls[0];
  expect(path).toMatch(/^e1\/Variant-[a-z0-9]+\.gpx$/);
  expect(opts).toEqual({ contentType: 'application/gpx+xml', upsert: false });
  expect(ops('event_tracks')).toContainEqual([['insert', [{ event_id: 'e1', path, name: 'Variant', position: 2 }]]]);
  // Unchanged tracks are not written; the first one is mirrored for older app versions.
  expect(ops('event_tracks').some((o) => o[0][0] === 'update' || o[0][0] === 'delete')).toBe(false);
  expect(ops('events')).toEqual([[['update', [{ track_path: 'e1/pujada-aa.gpx' }]], ['eq', ['id', 'e1']]]]);
});

it('renames, reorders and removes (deleting the removed file, best effort)', async () => {
  bucket().remove.mockRejectedValueOnce(new Error('offline'));
  await saveTracks('e1', [{ key: 't2', id: 't2', path: saved[1].path, name: ' Baixada pel coll ' }], saved);
  expect(ops('event_tracks')).toContainEqual([['delete', []], ['in', ['id', ['t1']]]]);
  expect(bucket().remove).toHaveBeenCalledWith(['e1/pujada-aa.gpx']);
  expect(ops('event_tracks')).toContainEqual([['update', [{ name: 'Baixada pel coll', position: 0 }]], ['eq', ['id', 't2']]]);
  expect(ops('events')).toEqual([[['update', [{ track_path: 'e1/baixada-bb.gpx' }]], ['eq', ['id', 'e1']]]]);
});

it('clears the mirrored track_path when every track is removed', async () => {
  await saveTracks('e1', [], saved);
  expect(bucket().remove).toHaveBeenCalledWith(['e1/pujada-aa.gpx', 'e1/baixada-bb.gpx']);
  expect(ops('events')).toEqual([[['update', [{ track_path: null }]], ['eq', ['id', 'e1']]]]);
});

it('a blank name falls back to the file name', async () => {
  await saveTracks('e1', [{ key: 'n1', name: '  ', file: { uri: 'blob:x', name: 'Coll de Pal.gpx' } }], []);
  expect(ops('event_tracks')[0][0][1]).toEqual([expect.objectContaining({ name: 'Coll de Pal', position: 0 })]);
});

it('fails the save when an upload fails', async () => {
  bucket().upload.mockResolvedValueOnce({ error: { message: 'too big' } });
  await expect(saveTracks('e1', [{ key: 'n1', name: 'X', file: { uri: 'blob:x', name: 'x.gpx' } }], [])).rejects.toThrow();
  expect(ops('event_tracks')).toEqual([]);
});
