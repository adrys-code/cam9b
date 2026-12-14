import { fireEvent, render, screen } from '@testing-library/react-native';

import { AppErrorBoundary, isStaleBundleError } from '@/lib/AppErrorBoundary';
import { initI18n } from '@/i18n';

beforeAll(() => initI18n('ca'));

describe('isStaleBundleError', () => {
  it('recognises a chunk that no longer exists after a deploy', () => {
    expect(isStaleBundleError(new Error('Loading module /_expo/static/js/web/profile-abc.js failed.'))).toBe(true);
    expect(isStaleBundleError(new TypeError('Failed to fetch dynamically imported module: https://x/a.js'))).toBe(true);
    expect(isStaleBundleError(Object.assign(new Error('x'), { name: 'ChunkLoadError' }))).toBe(true);
  });
  it('ignores ordinary errors', () => {
    expect(isStaleBundleError(new Error('Cannot read properties of undefined'))).toBe(false);
  });
});

it('reloads once when the bundle is stale', async () => {
  const reload = jest.fn();
  await render(<AppErrorBoundary error={new Error('Loading module /a.js failed.')} retry={jest.fn()} reload={reload} alreadyReloaded={false} />);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('shows a retry button for other errors instead of a blank page', async () => {
  const retry = jest.fn();
  const reload = jest.fn();
  await render(<AppErrorBoundary error={new Error('boom')} retry={retry} reload={reload} alreadyReloaded={false} />);
  expect(reload).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Torna-ho a provar'));
  expect(retry).toHaveBeenCalled();
});
