import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { StatsStrip } from '@/ui/StatsStrip';

const flat = (el: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(el.props.style);

it('draws rules only between cells: left/top per cell, grid pulled under a clipping row', async () => {
  await render(
    <StatsStrip
      stats={[
        { label: 'Data', value: '28 des.' },
        { label: 'Durada', value: '5 h' },
      ]}
    />,
  );
  for (const cell of screen.getAllByTestId('stats-cell')) {
    const s = flat(cell);
    expect(s.borderLeftWidth).toBe(1);
    expect(s.borderTopWidth).toBe(1);
    expect(s.borderRightWidth ?? 0).toBe(0);
  }
  const grid = screen.getByTestId('stats-grid');
  expect(flat(grid)).toMatchObject({ marginLeft: -1, marginTop: -1 });
  expect(flat(grid.parent!).overflow).toBe('hidden');
});
