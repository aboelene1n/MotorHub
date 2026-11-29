import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ListingManagement from './ListingManagement';
const { auth, patch, remove, navigate, notify } = vi.hoisted(() => ({
  auth: { user: { id: 'admin', role: 'admin' } },
  patch: vi.fn(),
  remove: vi.fn(),
  navigate: vi.fn(),
  notify: vi.fn(),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../context/ToastContext', () => ({ useToast: () => notify }));
vi.mock('../hooks/useSmoothNavigate', () => ({ default: () => navigate }));
vi.mock('../services/api', () => ({ default: { patch, delete: remove } }));
const vehicle = {
  _id: 'listing',
  title: 'Review car',
  seller: { _id: 'owner' },
  moderationStatus: 'Published',
};
const show = (v = vehicle) => {
  const onChange = vi.fn();
  render(
    <MemoryRouter>
      <ListingManagement vehicle={v} onChange={onChange} />
    </MemoryRouter>,
  );
  return onChange;
};
beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { id: 'admin', role: 'admin' };
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
test('admin hides only after a reason and explicit confirmation', async () => {
  const onChange = show();
  const u = userEvent.setup();
  patch.mockResolvedValue({ data: { vehicle: { ...vehicle, moderationStatus: 'Hidden' } } });
  await u.click(screen.getByRole('button', { name: 'Hide listing', exact: true }));
  expect(screen.getByRole('button', { name: 'Confirm hide' })).toBeDisabled();
  await u.type(screen.getByLabelText('Reason for hiding'), 'Correct the vehicle details.');
  expect(patch).not.toHaveBeenCalled();
  await u.click(screen.getByRole('button', { name: 'Confirm hide' }));
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  expect(patch).toHaveBeenCalledWith('/admin/vehicles/listing', {
    moderationStatus: 'Hidden',
    reason: 'Correct the vehicle details.',
  });
});
test('delete cancellation performs no write; booking conflict keeps an actionable error', async () => {
  show();
  const u = userEvent.setup();
  await u.click(screen.getByRole('button', { name: 'Delete listing', exact: true }));
  await u.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(remove).not.toHaveBeenCalled();
  await u.click(screen.getByRole('button', { name: 'Delete listing', exact: true }));
  remove.mockRejectedValue({
    response: { data: { message: 'Resolve active rental bookings before deleting this listing' } },
  });
  await u.click(screen.getByRole('button', { name: 'Confirm delete' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('active rental bookings');
  expect(navigate).not.toHaveBeenCalled();
});
test('owner has edit/delete without moderation; unrelated users have no controls', () => {
  auth.user = { id: 'owner', role: 'user' };
  const view = render(
    <MemoryRouter>
      <ListingManagement vehicle={vehicle} onChange={vi.fn()} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Edit listing' })).toHaveAttribute(
    'href',
    '/sell?edit=listing',
  );
  expect(screen.queryByRole('button', { name: 'Hide listing' })).not.toBeInTheDocument();
  view.unmount();
  auth.user = { id: 'other', role: 'user' };
  show();
  expect(screen.queryByRole('button', { name: 'Delete listing' })).not.toBeInTheDocument();
});
test('publish and successful delete use the existing protected API paths', async () => {
  const onChange = show({ ...vehicle, moderationStatus: 'Hidden' });
  const u = userEvent.setup();
  patch.mockResolvedValue({ data: { vehicle } });
  await u.click(screen.getByRole('button', { name: 'Publish listing', exact: true }));
  await u.click(screen.getByRole('button', { name: 'Confirm publish' }));
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  expect(patch).toHaveBeenCalledWith('/admin/vehicles/listing', {
    moderationStatus: 'Published',
    reason: '',
  });
  remove.mockResolvedValue({});
  await u.click(screen.getByRole('button', { name: 'Delete listing', exact: true }));
  await u.click(screen.getByRole('button', { name: 'Confirm delete' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('/admin?tab=vehicles'));
});
