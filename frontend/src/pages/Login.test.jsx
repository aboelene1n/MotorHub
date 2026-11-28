import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';
const { login, navigate } = vi.hoisted(() => ({ login: vi.fn(), navigate: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ login }) }));
vi.mock('../hooks/useSmoothNavigate', () => ({ default: () => navigate }));
beforeEach(() => vi.clearAllMocks());
const show = (state) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <Login />
    </MemoryRouter>,
  );
async function submit() {
  const u = userEvent.setup();
  await u.type(screen.getByLabelText('Email Address'), 'admin@example.test');
  await u.type(screen.getByLabelText('Password'), 'password-123');
  await u.click(screen.getByRole('button', { name: 'Sign In' }));
}
describe('Login form', () => {
  it('sends credentials and directs administrators to their separate workspace', async () => {
    login.mockResolvedValue({ user: { role: 'admin' } });
    show({ from: '/favorites' });
    await submit();
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('/admin', expect.objectContaining({ replace: true })),
    );
    expect(login).toHaveBeenCalledWith('admin@example.test', 'password-123');
  });
  it('announces failed sign-in and keeps the user on the form', async () => {
    login.mockRejectedValue({ response: { data: { message: 'Invalid email or password' } } });
    show();
    await submit();
    expect((await screen.findByRole('alert')).textContent).toContain('Invalid email or password');
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign In' }).disabled).toBe(false);
  });
  it('preserves the intended page for members', async () => {
    login.mockResolvedValue({ user: { role: 'user' } });
    show({ from: '/bookings' });
    await submit();
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        '/bookings',
        expect.objectContaining({ replace: true }),
      ),
    );
  });
});
