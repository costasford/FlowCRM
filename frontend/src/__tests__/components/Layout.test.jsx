import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Layout from '../../components/layout/Layout';
import { ThemeProvider } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';

jest.mock('../../contexts/AuthContext');

const logout = jest.fn();
const renderLayout = (role = 'agent') => {
  useAuth.mockReturnValue({ user: { id: 'u1', name: 'Dana Whitfield', email: 'dana@example.com', role }, logout });
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<p>Dashboard page</p>} />
            <Route path="account" element={<p>Account page</p>} />
            <Route path="team" element={<p>Team page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
};

// jsdom applies no stylesheet, so the desktop and the phone version of each
// control are both "visible" here, in this order.
const MENUS = [['desktop', 0], ['phone', 1]];
const POINTERS = [['a mouse', 'MouseLeft'], ['a finger', 'TouchA']];

describe('Layout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.matchMedia.mockReturnValue({ matches: false });
  });

  describe.each(MENUS)('the %s profile menu', (_name, index) => {
    const button = () => screen.getAllByRole('button', { name: 'User menu' })[index];

    test.each(POINTERS)('opens the account settings with %s and closes', async (_pointer, key) => {
      const user = userEvent.setup();
      const press = (target) => user.pointer([{ keys: `[${key}]`, target }]);
      renderLayout();
      await press(button());
      await press(screen.getByRole('menuitem', { name: 'Account settings' }));

      expect(screen.getByText('Account page')).toBeInTheDocument();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    test('closes when pressing elsewhere or on Escape', async () => {
      const user = userEvent.setup();
      renderLayout();
      await user.click(button());
      expect(button()).toHaveAttribute('aria-expanded', 'true');
      await user.click(screen.getByText('Dashboard page'));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();

      await user.click(button());
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(button()).toHaveFocus();
    });

    test('signs out', async () => {
      const user = userEvent.setup();
      renderLayout();
      await user.click(button());
      await user.click(screen.getByRole('menuitem', { name: 'Sign Out' }));
      expect(logout).toHaveBeenCalledTimes(1);
    });
  });

  test.each([['admin', 2], ['manager', 2], ['agent', 0]])('for %s, the Team link appears %i times', (role, times) => {
    renderLayout(role);
    expect(screen.queryAllByRole('link', { name: 'Team' })).toHaveLength(times);
    expect(screen.getAllByRole('link', { name: 'Tasks' })).toHaveLength(2);
  });

  test('the phone menu takes the focus, keeps it, and gives it back', async () => {
    const user = userEvent.setup();
    renderLayout();
    const opener = screen.getByRole('button', { name: 'Open navigation menu' });
    await user.click(opener);
    const menu = screen.getByRole('dialog', { name: 'Navigation menu' });
    const close = within(menu).getByRole('button', { name: 'Close navigation menu' });

    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(menu).getByRole('link', { name: 'Activities' })).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(opener).toHaveFocus();
  });

  test('the phone menu closes when the window becomes wide', async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const menu = screen.getByRole('dialog', { name: 'Navigation menu' });
    expect(menu).toHaveClass('flex');
    fireEvent(window, new Event('resize')); // jsdom's window is 1024 wide
    expect(menu).toHaveClass('hidden');
  });

  test('following a link in the phone menu marks it as current and closes the menu', async () => {
    const user = userEvent.setup();
    renderLayout('manager');
    const drawer = screen.getByRole('dialog', { name: 'Navigation menu' });
    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(drawer).not.toHaveClass('hidden');

    await user.click(within(drawer).getByRole('link', { name: 'Team' }));
    expect(screen.getByText('Team page')).toBeInTheDocument();
    expect(drawer).toHaveClass('hidden');
    expect(within(drawer).getByRole('link', { name: 'Team' })).toHaveAttribute('aria-current', 'page');
    expect(within(drawer).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  test('a new page takes the focus and names the tab', async () => {
    const user = userEvent.setup();
    renderLayout('admin');
    expect(document.title).toBe('Dashboard · FlowCRM');
    expect(screen.getByRole('main')).not.toHaveFocus();
    await user.click(screen.getAllByRole('link', { name: 'Team' })[0]);
    expect(await screen.findByText('Team page')).toBeInTheDocument();
    expect(document.title).toBe('Team · FlowCRM');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});
