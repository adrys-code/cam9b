import { clearRequestDraft, readRequestDraft, saveRequestDraft } from '../requestDraft';

const store = new Map<string, string>();
beforeAll(() => {
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});
afterAll(() => {
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
});
beforeEach(() => store.clear());

it('keeps the join fields across the Google round trip, once', () => {
  saveRequestDraft({ phone: '600111222', isFederated: true, motivation: 'Muntanya' });
  expect(readRequestDraft()).toEqual({ phone: '600111222', isFederated: true, motivation: 'Muntanya' });
  clearRequestDraft();
  expect(readRequestDraft()).toEqual({});
});

it('drops a malformed draft', () => {
  store.set('cam9b.joinDraft', '{"phone":12,"isFederated":"yes"}');
  expect(readRequestDraft()).toEqual({});
  store.set('cam9b.joinDraft', 'not json');
  expect(readRequestDraft()).toEqual({});
});

it('is empty without a draft', () => expect(readRequestDraft()).toEqual({}));
