import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const code = readFileSync(join(__dirname, '../../../public/sw.js'), 'utf8');

type Handler = (event: Record<string, unknown>) => void;

function loadWorker(windows: { url: string; focus: jest.Mock; postMessage: jest.Mock }[] = []) {
  const handlers: Record<string, Handler> = {};
  const self = {
    location: { origin: 'https://cam9b.pages.dev' },
    addEventListener: (type: string, fn: Handler) => {
      handlers[type] = fn;
    },
    skipWaiting: jest.fn(),
    registration: { showNotification: jest.fn(async () => undefined) },
    clients: { claim: jest.fn(), matchAll: jest.fn(async () => windows), openWindow: jest.fn(async () => undefined) },
  };
  new Function('self', code)(self);
  async function fire(type: string, event: Record<string, unknown>) {
    let pending: Promise<unknown> = Promise.resolve();
    handlers[type]({ ...event, waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
  }
  return { self, fire };
}

const pushEvent = (payload: unknown) => ({ data: { json: () => payload, text: () => String(payload) } });

it('shows the notice with its title, body and route', async () => {
  const { self, fire } = loadWorker();
  await fire('push', pushEvent({ title: 'CAM 9B', body: 'Nova sortida', url: '/events/e1' }));
  expect(self.registration.showNotification).toHaveBeenCalledWith(
    'CAM 9B',
    expect.objectContaining({ body: 'Nova sortida', data: { url: '/events/e1' } }),
  );
});

it('never keeps a route to another site', async () => {
  const { self, fire } = loadWorker();
  await fire('push', pushEvent({ title: 'x', body: 'y', url: 'https://evil.example' }));
  await fire('push', pushEvent({ title: 'x', body: 'y', url: '//evil.example' }));
  for (const call of self.registration.showNotification.mock.calls as unknown as [string, { data: { url: string } }][]) {
    expect(call[1].data.url).toBe('/');
  }
});

it('still shows something when the payload is not JSON', async () => {
  const { self, fire } = loadWorker();
  await fire('push', {
    data: {
      json: () => {
        throw new Error('bad');
      },
      text: () => 'hola',
    },
  });
  expect(self.registration.showNotification).toHaveBeenCalledWith('CAM 9B', expect.objectContaining({ body: 'hola' }));
});

it('a tap focuses the open app and tells it the route', async () => {
  const win = { url: 'https://cam9b.pages.dev/sortides', focus: jest.fn(async () => undefined), postMessage: jest.fn() };
  const { self, fire } = loadWorker([win]);
  const close = jest.fn();
  await fire('notificationclick', { notification: { close, data: { url: '/events/e1' } } });
  expect(close).toHaveBeenCalled();
  expect(win.focus).toHaveBeenCalled();
  expect(win.postMessage).toHaveBeenCalledWith({ type: 'open', url: '/events/e1' });
  expect(self.clients.openWindow).not.toHaveBeenCalled();
});

it('a tap opens the app on the route when it is closed', async () => {
  const { self, fire } = loadWorker();
  await fire('notificationclick', { notification: { close: jest.fn(), data: { url: '/material' } } });
  expect(self.clients.openWindow).toHaveBeenCalledWith('/material');
});
