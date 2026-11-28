import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    localStorage.removeItem('motorhub_token');

    api
      .get('/auth/profile')
      .then((response) => setUser(response.data.user || response.data))
      .catch(() => {
        localStorage.removeItem('motorhub_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const expire = () => {
      localStorage.removeItem('motorhub_token');
      setUser(null);
    };
    window.addEventListener('motorhub:session-expired', expire);
    return () => window.removeEventListener('motorhub:session-expired', expire);
  }, []);

  const login = async (email, password) => {
    const response = await api.post('/auth/login', {
      email,
      password,
    });

    setUser(response.data.user || response.data);

    return response.data;
  };

  const register = async (userData) => {
    const response = await api.post('/auth/register', userData);

    return response.data;
  };

  const updateProfile = async (details) => {
    const { data } = await api.patch('/auth/profile', details);
    setUser(data.user);
    return data.user;
  };
  const changePassword = async (passwords) => {
    const { data } = await api.patch('/auth/password', passwords);
    setUser(data.user);
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      localStorage.removeItem('motorhub_token');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, updateProfile, changePassword }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
