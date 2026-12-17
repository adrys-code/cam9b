import { fireEvent, render, screen } from '@testing-library/react-native';

import { colors } from '@/theme/tokens';
import { SubTabs } from '@/ui/SubTabs';

const tabs = [
  { value: 'a', label: 'Reservar' },
  { value: 'b', label: 'Les meves reserves', badge: 2, badgeLabel: 'Les meves reserves (2)' },
] as const;

it('keeps the default look: 44 px tabs, 2 px mustard underline, danger badge', async () => {
  await render(<SubTabs label="Seccions" tabs={[...tabs]} value="a" onChange={() => {}} />);
  expect(screen.getByRole('tab', { name: 'Reservar' })).toHaveStyle({ minHeight: 44, borderBottomWidth: 2, borderBottomColor: colors.mustard });
  expect(screen.getByText('2')).toHaveStyle({ backgroundColor: colors.danger });
});

it('page variant: taller tabs, a 3 px mustard underline and a mustard count', async () => {
  const onChange = jest.fn();
  await render(<SubTabs variant="page" label="Seccions" tabs={[...tabs]} value="a" onChange={onChange} />);
  const active = screen.getByRole('tab', { name: 'Reservar' });
  expect(active).toHaveStyle({ minHeight: 52, borderBottomWidth: 3, borderBottomColor: colors.mustard });
  expect(screen.getByRole('tab', { name: 'Les meves reserves (2)' })).toHaveStyle({ borderBottomColor: 'transparent' });
  expect(screen.getByText('2')).toHaveStyle({ backgroundColor: colors.mustard, color: colors.ink });
  await fireEvent.press(screen.getByRole('tab', { name: 'Les meves reserves (2)' }));
  expect(onChange).toHaveBeenCalledWith('b');
});
