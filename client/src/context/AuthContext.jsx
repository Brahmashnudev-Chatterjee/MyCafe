import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/auth/me")
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (credentials) => {
    const result = await apiRequest("/auth/login", { method: "POST", body: JSON.stringify(credentials) });
    if (result.user) setUser(result.user);
    return result;
  };

  const setupAdminMfa = async (challenge) => {
    const result = await apiRequest("/auth/mfa/setup", { method: "POST", body: JSON.stringify(challenge) });
    setUser(result.user);
    return result.user;
  };

  const verifyAdminMfa = async (challenge) => {
    const result = await apiRequest("/auth/mfa/verify", { method: "POST", body: JSON.stringify(challenge) });
    setUser(result.user);
    return result.user;
  };

  const register = async (details) => {
    const result = await apiRequest("/auth/register", { method: "POST", body: JSON.stringify(details) });
    setUser(result.user);
    return result.user;
  };

  const logout = async () => {
    await apiRequest("/auth/logout", { method: "POST" });
    setUser(null);
  };

  const value = useMemo(() => ({
    user,
    loading,
    login,
    register,
    logout,
    setupAdminMfa,
    verifyAdminMfa
  }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
