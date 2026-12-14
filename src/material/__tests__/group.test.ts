import { groupByCategory } from '../group';
import type { GearItem } from '../types';

const item = (name: string, category: GearItem['category']) => ({ id: name, name, category }) as GearItem;

describe('groupByCategory', () => {
  it('groups items in the club category order, skipping empty categories', () => {
    const groups = groupByCategory([
      item('Samarreta M', 'tshirts'),
      item('Altre', 'other'),
      item('Corda', 'climbing'),
      item('Grampons', 'snow'),
      item('Arnès', 'climbing'),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['climbing', 'snow', 'tshirts', 'other']);
    expect(groups[0].items.map((i) => i.name)).toEqual(['Corda', 'Arnès']);
  });

  it('puts legacy categories after the current ones', () => {
    const groups = groupByCategory([item('Tenda', 'camping'), item('Bastó', 'hiking')]);
    expect(groups.map((g) => g.category)).toEqual(['hiking', 'camping']);
  });

  it('returns no groups for no items', () => {
    expect(groupByCategory([])).toEqual([]);
  });
});
