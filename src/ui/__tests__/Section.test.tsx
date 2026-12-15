import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { PhotoCardCell } from '@/ui/Section';

it('caps a photo card cell, so a lone card in a row never grows to the full width', async () => {
  await render(
    <PhotoCardCell testID="cell">
      <Text>card</Text>
    </PhotoCardCell>,
  );
  expect(screen.getByTestId('cell')).toHaveStyle({ flexBasis: 300, maxWidth: 440 });
});
