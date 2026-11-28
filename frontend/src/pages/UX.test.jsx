import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import VehicleFilters from './VehicleFilters';
import Register from './Register';
import PasswordInput from '../components/PasswordInput';
const { navigate, register } = vi.hoisted(() => ({ navigate: vi.fn(), register: vi.fn() }));
vi.mock('../hooks/useSmoothNavigate', () => ({ default: () => navigate }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ register }) }));
beforeEach(() => vi.clearAllMocks());
const show = (element, url = '/cars/filters') =>
  render(<MemoryRouter initialEntries={[url]}>{element}</MemoryRouter>);
test('buyer filters apply dependent models and unformatted numeric bounds', async () => {
  show(<VehicleFilters />, '/rentals/filters?search=car&sort=price_asc');
  const u = userEvent.setup();
  expect(screen.getByLabelText('Model')).toBeDisabled();
  await u.selectOptions(screen.getByLabelText('Brand'), 'Toyota');
  await u.selectOptions(screen.getByLabelText('Model'), 'Corolla');
  await u.selectOptions(screen.getByLabelText('Brand'), 'BMW');
  expect(screen.getByLabelText('Model')).toHaveValue('');
  await u.selectOptions(screen.getByLabelText('Model'), '3 Series');
  await u.selectOptions(screen.getByLabelText('Year from'), '2020');
  await u.selectOptions(screen.getByLabelText('Year to'), '2027');
  await u.selectOptions(screen.getByLabelText('Body type'), 'Sedan');
  await u.type(screen.getByLabelText('Minimum price'), '1250000');
  expect(screen.getByLabelText('Minimum price')).toHaveValue('1,250,000');
  await u.click(screen.getByRole('button', { name: 'Show vehicles' }));
  const url = new URL(navigate.mock.calls[0][0], 'http://test');
  expect(url.pathname).toBe('/rentals');
  for (const [key, value] of Object.entries({
    brand: 'BMW',
    model: '3 Series',
    minYear: '2020',
    maxYear: '2027',
    bodyType: 'Sedan',
    minPrice: '1250000',
    search: 'car',
    sort: 'price_asc',
  }))
    expect(url.searchParams.get(key)).toBe(value);
});
test('reversed year and price ranges show adjacent accessible guidance and reset clears filters', async () => {
  show(<VehicleFilters />);
  const u = userEvent.setup();
  await u.selectOptions(screen.getByLabelText('Year from'), '2027');
  await u.selectOptions(screen.getByLabelText('Year to'), '2020');
  await u.click(screen.getByRole('button', { name: 'Show vehicles' }));
  expect(screen.getByLabelText('Year to')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('latest year');
  expect(navigate).not.toHaveBeenCalled();
  await u.click(screen.getByRole('button', { name: 'Reset preferences' }));
  await u.type(screen.getByLabelText('Minimum price'), '2000');
  await u.type(screen.getByLabelText('Maximum price'), '1000');
  await u.click(screen.getByRole('button', { name: 'Show vehicles' }));
  expect(screen.getByRole('alert')).toHaveTextContent('maximum price');
  expect(screen.getByLabelText('Maximum price')).toHaveAttribute('aria-describedby', 'price-error');
});
test('password visibility preserves contents without submitting the form', async () => {
  const submit = vi.fn();
  show(
    <form onSubmit={submit}>
      <label htmlFor="test-password">Password</label>
      <PasswordInput id="test-password" defaultValue="secret" />
    </form>,
  );
  const u = userEvent.setup();
  await u.click(screen.getByRole('button', { name: 'Show test password' }));
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  expect(screen.getByLabelText('Password')).toHaveValue('secret');
  await u.click(screen.getByRole('button', { name: 'Hide test password' }));
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(submit).not.toHaveBeenCalled();
});
test('registration labels optional phone and associates its validation error', async () => {
  show(<Register />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText('Full Name'), 'Test Person');
  await u.type(screen.getByLabelText('Email Address'), 'test@example.test');
  await u.type(screen.getByLabelText('Phone Number (optional)'), 'bad-phone');
  await u.type(screen.getByLabelText('Password'), 'long-password');
  await u.click(screen.getByRole('button', { name: 'Create Account' }));
  await waitFor(() =>
    expect(screen.getByLabelText('Phone Number (optional)')).toHaveAttribute(
      'aria-invalid',
      'true',
    ),
  );
  expect(screen.getByRole('alert')).toHaveTextContent('valid phone');
  expect(register).not.toHaveBeenCalled();
});
