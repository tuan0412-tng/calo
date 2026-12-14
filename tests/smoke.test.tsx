import { render, screen } from '@testing-library/react';
import App from '../src/App';

test('app renders the Today screen title', async () => {
  vi.stubEnv('VITE_DEMO', '1');
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Hôm nay' })).toBeInTheDocument();
});
