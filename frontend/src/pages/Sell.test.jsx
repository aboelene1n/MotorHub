import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Sell from './Sell';
const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('../services/api', () => ({ default: { post, get, delete: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'owner', role: 'user' } }),
}));
vi.mock('../hooks/useSmoothNavigate', () => ({ default: () => vi.fn() }));
beforeEach(() => vi.clearAllMocks());
const show = (url = '/sell') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Sell />
    </MemoryRouter>,
  );
test('brand selection limits models and clears a previous model', async () => {
  show();
  const user = userEvent.setup();
  const brand = screen.getByLabelText('Brand');
  const model = screen.getByLabelText('Model');
  expect(model).toBeDisabled();
  await user.selectOptions(brand, 'Toyota');
  await user.selectOptions(model, 'Corolla');
  await user.selectOptions(brand, 'BMW');
  expect(model).toHaveValue('');
  expect([...model.options].map((o) => o.value)).not.toContain('Corolla');
  expect([...model.options].map((o) => o.value)).toContain('3 Series');
  const years = [...screen.getByLabelText('Year').options].map((o) => o.value).filter(Boolean);
  expect(years).toHaveLength(48);
  expect(years[0]).toBe('2027');
  expect(years.at(-1)).toBe('1980');
  await user.selectOptions(screen.getByLabelText('Body type (optional)'), 'SUV');
});
test('formatted price submits as a number and custom vehicles remain supported', async () => {
  show();
  const user = userEvent.setup();
  post.mockResolvedValue({ data: { vehicle: { _id: 'saved', images: [] } } });
  await user.type(screen.getByLabelText('Listing title'), 'My vehicle');
  await user.selectOptions(screen.getByLabelText('Brand'), '__other');
  await user.type(screen.getByLabelText('Other brand name'), 'Rare brand');
  await user.selectOptions(screen.getByLabelText('Model'), '__other');
  await user.type(screen.getByLabelText('Other model name'), 'Rare model');
  await user.selectOptions(screen.getByLabelText('Year'), '2027');
  await user.type(screen.getByLabelText('Price (EGP)'), '1250000.50');
  expect(screen.getByLabelText('Price (EGP)')).toHaveValue('1,250,000.50');
  const location = screen.getByLabelText('Governorate');
  await user.selectOptions(location, location.options[1].value);
  await user.type(screen.getByLabelText('Description'), 'Vehicle details');
  await user.click(screen.getByRole('button', { name: 'Publish listing' }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      '/vehicles',
      expect.objectContaining({
        brand: 'Rare brand',
        model: 'Rare model',
        price: 1250000.5,
        year: 2027,
      }),
    ),
  );
});
test('editing retains older catalogue values without silently replacing them', async () => {
  get.mockResolvedValue({
    data: {
      brand: 'Legacy brand',
      model: 'Legacy model',
      year: 1975,
      bodyType: 'Estate',
      price: 100000,
    },
  });
  show('/sell?edit=existing');
  expect(await screen.findByLabelText('Brand')).toHaveValue('Legacy brand');
  expect(screen.getByLabelText('Model')).toHaveValue('Legacy model');
  expect(screen.getByLabelText('Year')).toHaveValue('1975');
  expect(screen.getByLabelText('Price (EGP)')).toHaveValue('100,000');
});
