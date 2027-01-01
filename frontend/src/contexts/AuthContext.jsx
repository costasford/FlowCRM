import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { authAPI } from '../utils/api';
import { tokenStorage } from '../utils/tokenStorage';
import { errorMessage } from '../utils/format';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Why the saved session could not be checked, if that was not a refusal.
  const [startError, setStartError] = useState('');

  // Check if user is logged in on app start
  const resumeSession = useCallback(async () => {
    setLoading(true);
    setStartError('');
    try {
      if (tokenStorage.hasToken()) {
        // Try to get current user with token
        const response = await authAPI.getCurrentUser();
        if (response && response.user) {
          setUser(response.user);
        }
      }
    } catch (error) {
      console.error('Auth initialization failed:', error);
      // Only a refused token is thrown away. After a dropped connection or a
      // server restart it is still good, so the person can simply try again.
      if (error.response?.status === 401) tokenStorage.removeToken();
      else setStartError(errorMessage(error, 'FlowCRM could not be reached.'));
    }
    setLoading(false);
  }, []);

  useEffect(() => { resumeSession(); }, [resumeSession]);

  const login = async (email, password) => {
    try {
      const response = await authAPI.login(email, password);
      const { token, user: userData } = response;
      
      // Store token in localStorage
      tokenStorage.setToken(token);
      tokenStorage.clearSignedOutReason();
      setUser(userData);
      setStartError('');
      
      return { success: true };
    } catch (error) {
      console.error('Login failed:', error);
      return { 
        success: false, 
        error: errorMessage(error, 'Login failed. Please try again.') 
      };
    }
  };

  const register = async (userData) => {
    try {
      const response = await authAPI.register(userData);
      const { token, user: newUser } = response;
      
      // Store token in localStorage
      tokenStorage.setToken(token);
      tokenStorage.clearSignedOutReason();
      setUser(newUser);
      
      return { success: true };
    } catch (error) {
      console.error('Registration failed:', error);
      return { 
        success: false, 
        error: errorMessage(error, 'Registration failed. Please try again.') 
      };
    }
  };

  const logout = async () => {
    tokenStorage.removeToken();
    tokenStorage.clearSignedOutReason();
    setUser(null);
    setStartError('');
  };

  /**
   * Call after the signed-in person changes their own account. A changed
   * password ends the old session, so the server sends a new token with it.
   */
  const updateUser = (updatedUser, token) => {
    if (token) tokenStorage.setToken(token);
    setUser(updatedUser);
  };

  const value = {
    user,
    login,
    logout,
    register,
    updateUser,
    resumeSession,
    startError,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};