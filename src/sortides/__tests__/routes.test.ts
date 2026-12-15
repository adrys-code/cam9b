import { reportEditHref, reportHref, reportSection } from '@/sortides/routes';

describe('crònica URLs', () => {
  it('keeps outing crònicas under /sortides', () => {
    for (const type of ['official_outing', 'private_outing'] as const) {
      expect(reportSection(type)).toBe('sortides');
      expect(reportHref('e1', type)).toBe('/sortides/e1');
      expect(reportEditHref('e1', type)).toBe('/sortides/e1/edit');
    }
  });

  it('puts event and meeting crònicas under /esdeveniments', () => {
    for (const type of ['event', 'meeting'] as const) {
      expect(reportSection(type)).toBe('esdeveniments');
      expect(reportHref('e1', type)).toBe('/esdeveniments/e1');
      expect(reportEditHref('e1', type)).toBe('/esdeveniments/e1/edit');
    }
  });
});
