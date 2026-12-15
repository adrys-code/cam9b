import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { clamp, pageTop, radius } from '@/theme/tokens';
import { Aside } from '@/ui/Detail';
import { heroSizes, PageHeader, PageHero } from '@/ui/PageTop';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 1440, height: 900, scale: 1, fontScale: 1 }),
}));

const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('PageHero', () => {
  it('home: takes its min height from the pageTop token (about half the window), never full screen', async () => {
    await render(<PageHero variant="home" image="https://example.com/a.jpg" title={{ line1: 'Pica', line2: 'd’Estats' }} />);
    const [min, vh, max] = pageTop.heroMinHeight;
    const s = style('page-hero');
    expect(s.minHeight).toBe(clamp(min, vh, max, 900));
    expect(s.minHeight).toBeLessThanOrEqual(max);
    expect(s.height).toBeUndefined();
    expect(screen.getByRole('header', { name: 'Pica d’Estats' })).toBeTruthy();
  });

  it('detail (default): a compact min height from pageTop.detail, well under the home hero', async () => {
    await render(<PageHero image="https://example.com/a.jpg" title={{ line1: 'Pica', line2: 'd’Estats' }} />);
    const [min, vh, max] = pageTop.detail.heroMinHeight;
    const h = style('page-hero').minHeight;
    expect(h).toBe(clamp(min, vh, max, 900));
    expect(h).toBeLessThanOrEqual(340);
    expect(h).toBeLessThan(clamp(...pageTop.heroMinHeight, 900));
  });

  it('detail: smaller headline than the home, one step smaller again for long titles', () => {
    expect(heroSizes('home', { line1: 'Pica' }).headline).toBe('hero');
    expect(heroSizes('detail', { line1: 'Pica d’Estats' }).headline).toBe('detail');
    const long = 'x'.repeat(pageTop.detail.longTitle + 1);
    expect(heroSizes('detail', { line1: long }).headline).toBe('detailLong');
    expect(heroSizes('detail', { line1: 'Pica', line2: long }).headline).toBe('detailLong');
    expect(pageTop.detail.headline[0][2]).toBeLessThanOrEqual(64);
    expect(pageTop.detail.headlineLong[0][2]).toBeLessThan(pageTop.detail.headline[0][2]);
  });

  it('is a plain ink band with no min height when there is no photo', async () => {
    await render(
      <PageHero image={null} title={{ line1: 'Assemblea' }} top={<Text>back</Text>} aside={<Text>12</Text>}>
        <Text>date</Text>
      </PageHero>,
    );
    expect(style('page-hero').minHeight).toBeUndefined();
    for (const text of ['back', 'Assemblea', 'date', '12']) expect(screen.getByText(text)).toBeTruthy();
  });
});

describe('PageHeader', () => {
  it('renders eyebrow, h1 and action, with a growing title block', async () => {
    await render(<PageHeader testID="t" eyebrow="(Arxiu)" title={{ line1: 'Les sortides' }} action={<Text>cta</Text>} />);
    expect(screen.getByText('(Arxiu)')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Les sortides' }).props['aria-level']).toBe(1);
    expect(screen.getByText('cta')).toBeTruthy();
    expect(style('t').flexGrow).toBeGreaterThan(0);
  });
});

it('rounds the detail aside with the panel radius and clips its content', async () => {
  await render(
    <Aside>
      <Text testID="row">row</Text>
    </Aside>,
  );
  const box = StyleSheet.flatten(screen.getByTestId('row').parent!.props.style);
  expect(box.borderRadius).toBe(radius.panel);
  expect(box.overflow).toBe('hidden');
});

describe('PageHero focus', () => {
  it('crops the photo around the cover point', async () => {
    await render(<PageHero image="https://example.com/a.jpg" focus={{ x: 30, y: 15 }} title={{ line1: 'Pica' }} />);
    expect(screen.getByTestId('page-hero-image').props.contentPosition).toEqual({ left: '30%', top: '15%' });
  });
});
