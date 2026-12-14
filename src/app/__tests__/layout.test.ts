import { shouldHoldForFonts } from '@/lib/startup';

it('web never blanks the static HTML while fonts load', () => {
  expect(shouldHoldForFonts('web', false)).toBe(false);
});
it('native keeps the splash screen until fonts are ready', () => {
  expect(shouldHoldForFonts('android', false)).toBe(true);
  expect(shouldHoldForFonts('android', true)).toBe(false);
});

describe('afterHydration', () => {
  const { afterHydration } = require('@/lib/startup');
  it('runs straight away on native', () => {
    const fn = jest.fn();
    afterHydration('android', fn);
    expect(fn).toHaveBeenCalled();
  });
  it('waits on web so the language switch cannot race React hydration', () => {
    jest.useFakeTimers();
    const fn = jest.fn();
    afterHydration('web', fn);
    expect(fn).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(fn).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
