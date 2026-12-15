import { HEADER_CTA_SIGNED_IN, HEADER_ONE_ROW, HEADER_ROOMY, headerLayout } from '@/public/headerLayout';

describe('headerLayout', () => {
  it('keeps the desktop bar with the links in it from HEADER_ONE_ROW', () => {
    expect(headerLayout(HEADER_ONE_ROW, false)).toEqual({ nav: 'row', wordmark: true, login: true, cta: true });
    expect(headerLayout(1440, true)).toEqual({ nav: 'row', wordmark: true, login: false, cta: true });
  });

  it('puts the links behind the menu button below HEADER_ONE_ROW', () => {
    for (const w of [0, 360, 390, 768, 1024, HEADER_ONE_ROW - 1]) {
      expect(headerLayout(w, false).nav).toBe('burger');
      expect(headerLayout(w, true).nav).toBe('burger');
    }
  });

  it('keeps wordmark, Entrar and the CTA in a tablet bar', () => {
    expect(headerLayout(HEADER_ROOMY, false)).toEqual({ nav: 'burger', wordmark: true, login: true, cta: true });
    expect(headerLayout(1024, true)).toEqual({ nav: 'burger', wordmark: true, login: false, cta: true });
  });

  it('on phones keeps the join CTA for visitors and moves Entrar into the menu', () => {
    for (const w of [0, 360, 390, HEADER_ROOMY - 1]) expect(headerLayout(w, false)).toEqual({ nav: 'burger', wordmark: false, login: false, cta: true });
  });

  it('on narrow phones moves the signed-in CTA into the menu, beside the avatar it has no room', () => {
    expect(headerLayout(360, true).cta).toBe(false);
    expect(headerLayout(390, true).cta).toBe(false);
    expect(headerLayout(HEADER_CTA_SIGNED_IN, true).cta).toBe(true);
  });
});
