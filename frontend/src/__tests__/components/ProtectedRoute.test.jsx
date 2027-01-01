import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../../components/auth/ProtectedRoute';
import { AuthProvider } from '../../contexts/AuthContext';
import { authAPI } from '../../utils/api';
import { tokenStorage } from '../../utils/tokenStorage';

jest.mock('../../utils/api');

const open = () => render(
  <AuthProvider>
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<ProtectedRoute><p>Private page</p></ProtectedRoute>} />
        <Route path="/login" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>
  </AuthProvider>
);

describe('opening the app with a saved session', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    tokenStorage.setToken('saved');
  });
  afterEach(() => tokenStorage.removeToken());

  test('a refused session goes to the sign-in page and is forgotten', async () => {
    authAPI.getCurrentUser.mockRejectedValue({ response: { status: 401, data: { error: 'Session ended' } } });
    open();
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(tokenStorage.hasToken()).toBe(false);
  });

  test('a server that cannot answer is explained, and trying again resumes the session', async () => {
    authAPI.getCurrentUser
      .mockRejectedValueOnce({ response: { status: 503, data: {} }, userMessage: 'Service temporarily unavailable.' })
      .mockResolvedValue({ user: { id: 'u1', name: 'Dana' } });
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Service temporarily unavailable.');
    expect(tokenStorage.hasToken()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Private page')).toBeInTheDocument();
  });

  test('on a shared computer, the person can sign out from there', async () => {
    authAPI.getCurrentUser.mockRejectedValue({ response: { status: 503, data: {} } });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(tokenStorage.hasToken()).toBe(false);
  });
});
