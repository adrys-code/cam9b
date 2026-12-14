import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ActivityCarousel } from '@/public/ActivityCarousel';
import { ACTIVITY_PHOTOS } from '@/public/activityPhotos';
import { initI18n } from '@/i18n';

const photos = ['/activities/a.jpg', '/activities/b.jpg'];

beforeAll(() => initI18n('ca'));

describe('ActivityCarousel', () => {
  afterEach(() => jest.useRealTimers());

  it('renders one image and one dot per photo', async () => {
    await render(<ActivityCarousel photos={photos} label="Escalada" />);
    expect(screen.getAllByLabelText(/^Escalada · \d de 2$/)).toHaveLength(2);
    expect(screen.getAllByTestId('carousel-dot')).toHaveLength(2);
  });

  it('renders nothing without photos', async () => {
    await render(<ActivityCarousel photos={[]} label="Material" />);
    expect(screen.toJSON()).toBeNull();
  });

  it('shows no dots for a single photo', async () => {
    await render(<ActivityCarousel photos={['/activities/a.jpg']} label="Trail" />);
    expect(screen.getByLabelText('Trail')).toBeTruthy();
    expect(screen.queryAllByTestId('carousel-dot')).toHaveLength(0);
  });

  it('advances to the next photo on its own and when a dot is pressed', async () => {
    jest.useFakeTimers();
    await render(<ActivityCarousel photos={photos} label="Escalada" />);
    const dots = () => screen.getAllByTestId('carousel-dot').map((d) => d.props.accessibilityState?.selected);
    expect(dots()).toEqual([true, false]);
    await act(async () => {
      jest.advanceTimersByTime(4100);
    });
    expect(dots()).toEqual([false, true]);
    await fireEvent.press(screen.getAllByTestId('carousel-dot')[0]);
    expect(dots()).toEqual([true, false]);
  });

  it('has at least one photo for every activity, each served from public/', () => {
    for (const photos of Object.values(ACTIVITY_PHOTOS)) {
      expect(photos.length).toBeGreaterThan(0);
      for (const url of photos) expect(existsSync(join(__dirname, '..', '..', '..', 'public', url))).toBe(true);
    }
  });
});
