import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react-native';

import { ActivityPhoto } from '@/public/ActivityPhoto';
import { ACTIVITY_PHOTOS } from '@/public/activityPhotos';

describe('activity photos', () => {
  it('shows one static photo, with no dots', async () => {
    await render(<ActivityPhoto photo="/activities/escalada.jpg" label="Escalada" />);
    expect(screen.getAllByLabelText('Escalada')).toHaveLength(1);
    expect(screen.queryAllByTestId('carousel-dot')).toHaveLength(0);
  });

  it('has one photo per activity, served from public/, none taken from events', () => {
    for (const url of Object.values(ACTIVITY_PHOTOS)) {
      expect(existsSync(join(__dirname, '..', '..', '..', 'public', url))).toBe(true);
      expect(url).not.toMatch(/rocobloc/);
    }
  });
});
