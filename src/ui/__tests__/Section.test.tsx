import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { PhotoCardCell, SectionContainer } from '@/ui/Section';

it('caps a photo card cell, so a lone card in a row never grows to the full width', async () => {
  await render(
    <PhotoCardCell testID="cell">
      <Text>card</Text>
    </PhotoCardCell>,
  );
  expect(screen.getByTestId('cell')).toHaveStyle({ flexBasis: 300, maxWidth: 440 });
});

it('draws a section rule over the content column only, like «On som», not across the page', async () => {
  await render(
    <SectionContainer testID="band" rule>
      <Text>section</Text>
    </SectionContainer>,
  );
  const band = screen.getByTestId('band');
  expect(band).not.toHaveStyle({ borderTopWidth: 1 });
  const column = band.children[0] as never;
  expect(column).toHaveStyle({ borderTopWidth: 2 });
  // Gutters as margins, so the rule stops where the content does.
  expect(column).not.toHaveStyle({ paddingHorizontal: expect.any(Number) });
});
