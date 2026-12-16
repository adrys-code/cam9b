import { render, screen } from '@testing-library/react-native';

import { StyleSheet } from 'react-native';

import { initI18n } from '@/i18n';
import { fonts } from '@/theme/tokens';

import { GEAR_GROUPS } from '../gearCatalog';
import { GearPicker } from '../GearPicker';

const chipNames = () => screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel as string);
const FIRST = GEAR_GROUPS[0].items.length;

describe('GearPicker', () => {
  afterEach(() => initI18n('ca'));

  it('lists "Alpinisme" first, as single items in alphabetical order (ca), under a bold heading', async () => {
    initI18n('ca');
    await render(<GearPicker label="Què cal portar" value="" onChange={jest.fn()} />);
    expect(StyleSheet.flatten(screen.getByText('Alpinisme').props.style)).toMatchObject({ fontFamily: fonts.bodySemiBold });
    expect(chipNames().slice(0, FIRST)).toEqual([
      'Braga de coll', 'Crampons', 'Gorro', 'Guants', 'Jaqueta de plomes', 'Piolet', 'Polaines', 'Raquetes de neu', 'Roba tèrmica',
    ]);
    expect(screen.queryByText(/parells/)).toBeNull();
  });

  it('sorts every group by the reader\'s language (es) and keeps stored picks checked', async () => {
    initI18n('es');
    await render(<GearPicker label="Qué llevar" value={'@thickSocks\n@iceAxe'} onChange={jest.fn()} />);
    const names = chipNames();
    let start = 0;
    for (const g of GEAR_GROUPS) {
      const group = names.slice(start, start + g.items.length);
      expect(group).toEqual([...group].sort((a, b) => a.localeCompare(b, 'es')));
      start += g.items.length;
    }
    expect(names.slice(0, 4)).toEqual(['Braga de cuello', 'Chaqueta de plumas', 'Crampones', 'Gorro']);
    expect(screen.getByRole('checkbox', { name: 'Calcetines gruesos' }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole('checkbox', { name: 'Piolet' }).props.accessibilityState).toMatchObject({ checked: true });
  });
});
