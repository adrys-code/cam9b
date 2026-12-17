import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { CategoryList } from '@/ui/CategoryList';
import { Pager } from '@/ui/Pager';
import { StableHeight } from '@/ui/StableHeight';

beforeAll(() => initI18n('ca'));

describe('Pager', () => {
  it('shows «‹ Anterior · 2 / 3 · Següent ›» and moves between pages', async () => {
    const onChange = jest.fn();
    await render(<Pager page={1} pageCount={3} onChange={onChange} />);
    const nav = screen.getByLabelText('Pàgines');
    expect(within(nav).getByText('2 / 3')).toBeTruthy();
    expect(within(nav).getByLabelText('Pàgina 2 de 3')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '‹ Anterior' }));
    expect(onChange).toHaveBeenLastCalledWith(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Següent ›' }));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('stays in place on a single page, with both buttons disabled', async () => {
    await render(<Pager page={0} pageCount={1} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: '‹ Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Següent ›' })).toBeDisabled();
    expect(screen.getByText('1 / 1')).toBeTruthy();
  });
});

describe('CategoryList', () => {
  it('can say each option its own way («Roba, 2 productes»)', async () => {
    await render(
      <CategoryList
        label="Categories"
        options={[{ value: 'roba', label: 'Roba', count: 2 }]}
        value="roba"
        onChange={() => {}}
        optionLabel={(c) => `${c.label}, ${c.count} productes`}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Roba, 2 productes' })).toBeTruthy();
  });

  it('is a radio group of categories with counts', async () => {
    const onChange = jest.fn();
    await render(
      <CategoryList
        label="Categoria"
        options={[
          { value: 'all', label: 'Tot', count: 3 },
          { value: 'snow', label: 'Neu', count: 1 },
        ]}
        value="all"
        onChange={onChange}
      />,
    );
    const group = screen.getByLabelText('Categoria');
    expect(within(group).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Tot, 3', 'Neu, 1']);
    expect(within(group).getByRole('radio', { name: 'Tot, 3' }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(within(group).getByRole('radio', { name: 'Neu, 1' }));
    expect(onChange).toHaveBeenCalledWith('snow');
  });
});

describe('StableHeight', () => {
  const layout = (h: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height: h } } });

  it('keeps the tallest height it has had, until its key changes', async () => {
    const { rerender } = await render(<StableHeight resetKey="a" testID="area" />);
    const area = () => screen.getByTestId('area');
    await fireEvent(area(), 'layout', layout(600));
    expect(area()).toHaveStyle({ minHeight: 600 });
    await fireEvent(area(), 'layout', layout(200));
    expect(area()).toHaveStyle({ minHeight: 600 });
    await rerender(<StableHeight resetKey="b" testID="area" />);
    expect(area()).not.toHaveStyle({ minHeight: 600 });
  });
});
