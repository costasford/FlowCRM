import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from '../../pages/auth/Login';
import { AuthProvider } from '../../contexts/AuthContext';
import { ThemeProvider } from '../../contexts/ThemeContext';
import { tokenStorage } from '../../utils/tokenStorage';

jest.mock('../../utils/api');

test('says why someone was signed out, even if the page loads twice, until they sign in', async () => {
  window.matchMedia.mockReturnValue({ matches: false });
  const open = () => render(<ThemeProvider><AuthProvider><MemoryRouter><Login /></MemoryRouter></AuthProvider></ThemeProvider>);
  tokenStorage.setSignedOutReason('You were signed out.');

  open().unmount();
  open();
  expect(await screen.findByText('You were signed out.')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Try Demo Account' }));
  await waitFor(() => expect(tokenStorage.hasToken()).toBe(true));
  expect(tokenStorage.getSignedOutReason()).toBe('');
});
