import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { InstagramLink } from '@/ui/InstagramLink';

describe('InstagramLink', () => {
  it('shows the Instagram glyph instead of the handle and opens the profile', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<InstagramLink url="https://www.instagram.com/cam9barris/" handle="cam9barris" />);
    const link = screen.getByRole('link', { name: 'Instagram @cam9barris' });
    expect(screen.queryByText(/@cam9barris/)).toBeNull();
    expect(screen.getByTestId('instagram-glyph', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(link);
    expect(open).toHaveBeenCalledWith('https://www.instagram.com/cam9barris/');
  });
});
