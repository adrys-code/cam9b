import { contentPositionOf, focusFor, parseCoverFocus, pointFrom } from '@/events/coverFocus';

describe('cover focus', () => {
  it('reads a stored point and rejects anything else', () => {
    expect(parseCoverFocus({ path: 'u/a.jpg', x: 40, y: 22.5 })).toEqual({ path: 'u/a.jpg', x: 40, y: 22.5 });
    expect(parseCoverFocus(null)).toBeNull();
    expect(parseCoverFocus({ x: 40, y: 20 })).toBeNull();
    expect(parseCoverFocus({ path: 'a', x: '40', y: 20 })).toBeNull();
    expect(parseCoverFocus({ path: 'a', x: 140, y: 20 })).toBeNull();
  });

  it('applies the point only to the photo it was set on', () => {
    const focus = { path: 'u/a.jpg', x: 40, y: 20 };
    expect(focusFor(focus, 'u/a.jpg')).toEqual({ x: 40, y: 20 });
    expect(focusFor(focus, 'u/b.jpg')).toBeNull();
    expect(focusFor(focus, null)).toBeNull();
    expect(focusFor(null, 'u/a.jpg')).toBeNull();
  });

  it('turns a point into expo-image contentPosition, centred when there is none', () => {
    expect(contentPositionOf({ x: 40, y: 20 })).toEqual({ left: '40%', top: '20%' });
    expect(contentPositionOf(null)).toBe('center');
  });

  it('turns a tap on the picker into a rounded, clamped percentage', () => {
    expect(pointFrom(50, 25, { width: 200, height: 100 })).toEqual({ x: 25, y: 25 });
    expect(pointFrom(-10, 130, { width: 200, height: 100 })).toEqual({ x: 0, y: 100 });
    expect(pointFrom(33.333, 10, { width: 100, height: 100 })).toEqual({ x: 33.3, y: 10 });
    expect(pointFrom(10, 10, { width: 0, height: 0 })).toBeNull();
  });
});
