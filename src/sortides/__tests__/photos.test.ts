import { photoUrl } from '../photos';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `http://127.0.0.1:54321/storage/v1/object/public/${bucket}/${path}` },
        }),
      }),
    },
  },
}));

describe('photoUrl', () => {
  it('returns site paths as they are (seed photos)', () => {
    expect(photoUrl('/seed/x.jpg')).toBe('/seed/x.jpg');
  });

  it('returns absolute URLs as they are', () => {
    expect(photoUrl('https://a/b.jpg')).toBe('https://a/b.jpg');
  });

  it('builds the public URL of an uploaded photo in report-photos', () => {
    expect(photoUrl('u1/p.jpg')).toContain('/storage/v1/object/public/report-photos/u1/p.jpg');
  });
});
