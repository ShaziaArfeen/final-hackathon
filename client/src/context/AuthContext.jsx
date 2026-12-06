import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../api/axios.js';
import { TRANSLATIONS } from '../utils/i18n.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [providerProfile, setProviderProfile] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('sahulat_token'));
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState(() => localStorage.getItem('sahulat_lang') || 'en');

  const refreshUser = useCallback(async () => {
    const saved = localStorage.getItem('sahulat_token');
    if (!saved) {
      setUser(null);
      setProviderProfile(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setProviderProfile(data.providerProfile || null);
    } catch {
      localStorage.removeItem('sahulat_token');
      setToken(null);
      setUser(null);
      setProviderProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    localStorage.setItem('sahulat_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setProviderProfile(data.providerProfile || null);
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('sahulat_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setProviderProfile(data.providerProfile || null);
    return data;
  };

  const logout = () => {
    localStorage.removeItem('sahulat_token');
    setToken(null);
    setUser(null);
    setProviderProfile(null);
  };

  const toggleLang = () => {
    const next = lang === 'en' ? 'ur' : 'en';
    setLang(next);
    localStorage.setItem('sahulat_lang', next);
  };

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        providerProfile,
        setProviderProfile,
        token,
        loading,
        login,
        register,
        logout,
        refreshUser,
        lang,
        toggleLang,
        t
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
