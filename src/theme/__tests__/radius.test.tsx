import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { KindChooser } from '@/events/KindChooser';
import { initI18n } from '@/i18n';
import { radius } from '@/theme/tokens';
import { buttonStyles } from '@/ui/Button';
import { fieldInput } from '@/ui/TextField';

describe('radius tokens', () => {
  it('has no square token, so a box can never come out square by picking one', () => {
    for (const v of Object.values(radius)) expect(v).toBeGreaterThan(0);
  });

  it('rounds inputs and rectangular buttons with radius.control', () => {
    expect(fieldInput.borderRadius).toBe(radius.control);
    expect(StyleSheet.flatten(buttonStyles.base)?.borderRadius).toBe(radius.control);
  });
});

describe('KindChooser', () => {
  beforeAll(() => initI18n('ca'));

  it('draws both "Què vols crear?" cards as rounded panels, selected or not', async () => {
    await render(<KindChooser initialKind="sortida" value={null} onChange={() => {}} />);
    expect(screen.getByText('Què vols crear?')).toBeTruthy();
    const cards = screen.getAllByRole('button');
    expect(cards).toHaveLength(2);
    for (const c of cards) expect(StyleSheet.flatten(c.props.style).borderRadius).toBe(radius.panel);
  });
});
