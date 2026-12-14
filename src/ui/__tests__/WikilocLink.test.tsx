import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { WikilocLink } from '@/ui/WikilocLink';

describe('WikilocLink', () => {
  it('shows the Wikiloc mark with the text label and opens the track', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<WikilocLink url="https://ca.wikiloc.com/rutes/pica-12345678" label="Veure el track a Wikiloc →" />);
    const link = screen.getByRole('link', { name: 'Veure el track a Wikiloc →' });
    expect((link.props as { href?: string }).href).toBe('https://ca.wikiloc.com/rutes/pica-12345678');
    expect(within(link).getByTestId('wikiloc-logo', { includeHiddenElements: true })).toBeTruthy();
    expect(within(link).getByText('Veure el track a Wikiloc\u00A0→')).toBeTruthy();
    await fireEvent.press(link);
    expect(open).toHaveBeenCalledWith('https://ca.wikiloc.com/rutes/pica-12345678');
  });
});
