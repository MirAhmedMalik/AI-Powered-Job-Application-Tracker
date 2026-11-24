import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { refreshSession, setAccessToken } from "../services/api";

const AuthContext = createContext(null);

// Only says "this browser has a session" (the value is the user id). The real proof is the httpOnly cookie.
const FLAG = "hasSession";

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while checking the session
  const [offline, setOffline] = useState(false); // has a session, but the server can't be reached
  const [notice, setNotice] = useState(""); // why the user was sent to the login page
  const [exitTo, setExitTo] = useState(""); // where a chosen logout goes (route guard reads it)

  // on page load: if this browser had a session, get a fresh access token
  const restore = useCallback(async () => {
    localStorage.removeItem("token"); // tokens from before v3 are no longer used
    if (!localStorage.getItem(FLAG)) return setLoading(false);
    setLoading(true);
    setOffline(false);
    try {
      const data = await refreshSession();
      localStorage.setItem(FLAG, data.user.id);
      setUser(data.user);
    } catch (err) {
      if (err.response?.status === 401) localStorage.removeItem(FLAG);
      else setOffline(true); // server asleep or no internet: keep the session, offer a retry
    }
    setLoading(false);
  }, []);

  useEffect(() => { restore(); }, [restore]);

  const forget = () => {
    setAccessToken("");
    localStorage.removeItem(FLAG);
    setUser(null);
  };

  const logout = useCallback((to = "/login") => {
    api.post("/auth/logout").catch(() => {}); // the browser forgets the session either way
    setNotice("");
    setExitTo(to);
    forget();
    setTimeout(() => setExitTo(""), 500);
  }, []);

  // the server says the session is over
  useEffect(() => {
    const onExpired = () => {
      if (!localStorage.getItem(FLAG)) return; // already handled (several requests can fail together)
      setNotice(
        user?.isDemo
          ? "Your demo session ended. Open a new one, or create an account to keep your work."
          : "Your session ended. Log in again to continue."
      );
      forget();
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [user]);

  // another tab logged out, or logged in as someone else
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== FLAG || !user) return;
      if (!e.newValue) {
        setAccessToken("");
        setExitTo("/login");
        setUser(null);
        setTimeout(() => setExitTo(""), 500);
      } else if (e.newValue !== user.id) window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [user]);

  // after login / register / demo
  const saveLogin = (data) => {
    setAccessToken(data.token);
    localStorage.setItem(FLAG, data.user.id);
    setNotice("");
    setOffline(false);
    setUser(data.user);
  };

  const value = useMemo(
    () => ({
      user,
      loading,
      offline,
      notice,
      exitTo,
      logout,
      retry: restore,
      login: async (email, password) => saveLogin((await api.post("/auth/login", { email, password })).data),
      register: async (name, email, password) =>
        saveLogin((await api.post("/auth/register", { name, email, password })).data),
      startDemo: async () => saveLogin((await api.post("/auth/demo")).data),
      updateProfile: async (data) => setUser((await api.put("/auth/me", data)).data.user),
      changePassword: (data) => api.put("/auth/password", data),
    }),
    [user, loading, offline, notice, exitTo, logout, restore]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
