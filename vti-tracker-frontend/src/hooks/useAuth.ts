import api from '../adminApi';
import { useState, useEffect } from "react";
import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem("vti_admin_user");
    if (stored) {
      try {
        setUser(JSON.parse(stored));
      } catch (e) {
        console.error(e);
      }
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    await api.get('/csrf-cookie');
    const response = await api.post('/admin/login', {
      username: username.trim(),
      password,
    });
    const userData = response.data.user;
    setUser(userData);
    localStorage.setItem("vti_admin_user", JSON.stringify(userData));
    return userData;
  };

  const register = async (formData) => {
    return axios.post(`${API_BASE_URL}/api/register`, formData);
  };

  const logout = () => {
    api.post('/logout').catch(() => console.warn('Server session could not be closed.'));
    setUser(null);
    localStorage.removeItem("vti_admin_user");
  };

  return { user, loading, login, register, logout };
}
