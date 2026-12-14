import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';

import { GEAR_GROUPS } from '../gearCatalog';
import { GearPicker } from '../GearPicker';

const chipNames = () => screen.getAllByRole('checkbox').map((c) => c.props.accessibilityLabel as string);
const CLOTHING = GEAR_GROUPS.find((g) => g.key === 'clothing')!.items.length;

describe('GearPicker', () => {
  afterEach(() => initI18n('ca'));

  it('lists "Roba i calçat" as single items in alphabetical order (ca)', async () => {
    initI18n('ca');
    await render(<GearPicker label="Què cal portar" value="" onChange={jest.fn()} />);
    expect(screen.getByText('Roba i calçat')).toBeTruthy();
    expect(chipNames().slice(0, CLOTHING)).toEqual([
      'Anorac', 'Barret', 'Botes', 'Braga de coll', 'Gorra', 'Gorro', 'Guants', "Guants d'hivern", 'Impermeable',
      'Jaqueta de plomes', 'Mitjons gruixuts', 'Paravents', 'Polar', 'Roba tèrmica', 'Sabatilles de trail',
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
    expect(names.slice(0, 4)).toEqual(['Anorak', 'Botas', 'Braga de cuello', 'Calcetines gruesos']);
    expect(screen.getByRole('checkbox', { name: 'Calcetines gruesos' }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole('checkbox', { name: 'Piolet' }).props.accessibilityState).toMatchObject({ checked: true });
  });
});
