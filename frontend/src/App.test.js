import { render, screen } from '@testing-library/react';
import App from './App';

test('renders dashboard title', () => {
  render(<App />);
  const heading = screen.getByText(/expense tracker dashboard/i);
  expect(heading).toBeInTheDocument();
});
