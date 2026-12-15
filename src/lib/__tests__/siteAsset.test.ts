import { Platform } from 'react-native';

import { siteAsset } from '@/lib/siteAsset';
import { env } from '@/lib/env';
import { coverUrl } from '@/events/api';
import { sectionPhotoUrl } from '@/sections/api';
import { photoUrl } from '@/sortides/photos';
import { gearPhotoUrl } from '@/material/api';

jest.unmock('@/sections/api');
jest.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: (b: string) => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://store/${b}/${p}` } }) }) } },
}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-image-picker', () => ({}));

const setOS = (os: 'web' | 'android') => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
afterEach(() => setOS('web'));

describe('siteAsset', () => {
  it('keeps site paths relative on the web', () => {
    setOS('web');
    expect(siteAsset('/seed/a.jpg')).toBe('/seed/a.jpg');
  });

  it('points site paths at the website in the app, where there is no site to be relative to', () => {
    setOS('android');
    expect(siteAsset('/seed/a.jpg')).toBe(`${env.siteUrl}/seed/a.jpg`);
  });

  it('leaves absolute URLs alone', () => {
    setOS('android');
    expect(siteAsset('https://x.test/a.jpg')).toBe('https://x.test/a.jpg');
  });

  it('is used by every photo URL helper, so default photos load in the app', () => {
    setOS('android');
    expect(sectionPhotoUrl('/seed/a.jpg')).toBe(`${env.siteUrl}/seed/a.jpg`);
    expect(photoUrl('/seed/a.jpg')).toBe(`${env.siteUrl}/seed/a.jpg`);
    expect(coverUrl('/seed/a.jpg')).toBe(`${env.siteUrl}/seed/a.jpg`);
    expect(gearPhotoUrl('/gear/rope.jpg')).toBe(`${env.siteUrl}/gear/rope.jpg`);
    expect(sectionPhotoUrl('u/1.jpg')).toBe('https://store/section-photos/u/1.jpg');
  });

  it('loads gear photos from the site in the app, and keeps them relative on the web', () => {
    setOS('android');
    expect(gearPhotoUrl('/seed/a.jpg')).toBe(`${env.siteUrl}/seed/a.jpg`);
    expect(gearPhotoUrl('https://x.test/a.jpg')).toBe('https://x.test/a.jpg');
    expect(gearPhotoUrl('u/1.jpg')).toBe('https://store/gear-photos/u/1.jpg');
    expect(gearPhotoUrl(null)).toBeNull();
    setOS('web');
    expect(gearPhotoUrl('/gear/rope.jpg')).toBe('/gear/rope.jpg');
  });
});
