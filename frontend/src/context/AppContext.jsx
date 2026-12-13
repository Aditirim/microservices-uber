import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_BASE_URL, setActivityListener } from '../services/apiClient';
import { uberApi } from '../services/uberApi';
import {
  clearCaptainSession,
  clearUserSession,
  loadCaptainSession,
  loadUserSession,
  saveCaptainSession,
  saveUserSession,
} from '../utils/storage';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [userSession, setUserSession] = useState(() => loadUserSession());
  const [captainSession, setCaptainSession] = useState(() => loadCaptainSession());
  const [currentRide, setCurrentRide] = useState(null);
  const [incomingRide, setIncomingRide] = useState(null);
  const [acceptedRideNotification, setAcceptedRideNotification] = useState(null);

  const [gatewayHealth, setGatewayHealth] = useState({
    state: 'checking', // checking | online | offline
    checkedAt: null,
    error: '',
  });

  // Tracks only genuinely observed backend interactions in this session
  const [observedServices, setObservedServices] = useState({
    user: false,
    captain: false,
    ride: false,
    rabbitmq: false,
    mongodb: false,
  });

  const [activities, setActivities] = useState([]);
  const [toast, setToast] = useState(null);

  const notify = useCallback((type, message) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const markObserved = useCallback((updates) => {
    setObservedServices((prev) => ({ ...prev, ...updates }));
  }, []);

  useEffect(() => {
    setActivityListener((entry) => {
      setActivities((prev) => [entry, ...prev].slice(0, 100));
      if (entry.ok && entry.status >= 200 && entry.status < 300) {
        if (entry.endpoint.startsWith('/user') && entry.status === 200) {
          markObserved({ user: true, mongodb: true });
          if (entry.endpoint.includes('accepted-ride')) markObserved({ rabbitmq: true });
        }
        if (entry.endpoint.startsWith('/captain') && entry.status === 200) {
          markObserved({ captain: true, mongodb: true });
          if (entry.endpoint.includes('new-ride')) markObserved({ rabbitmq: true });
        }
        if (entry.endpoint.startsWith('/ride') && entry.status === 200) {
          markObserved({ ride: true, mongodb: true, rabbitmq: true });
        }
      }
    });
    return () => setActivityListener(null);
  }, [markObserved]);

  const checkHealth = useCallback(async () => {
    setGatewayHealth((prev) => ({ ...prev, state: 'checking', error: '' }));
    try {
      const res = await uberApi.getHealth();
      if (res.data?.status === 'ok') {
        setGatewayHealth({ state: 'online', checkedAt: new Date().toISOString(), error: '' });
      } else {
        setGatewayHealth({
          state: 'offline',
          checkedAt: new Date().toISOString(),
          error: 'Unexpected health payload from Gateway.',
        });
      }
    } catch (err) {
      setGatewayHealth({
        state: 'offline',
        checkedAt: new Date().toISOString(),
        error: err?.message || 'Gateway unreachable.',
      });
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const setAuthenticatedUser = useCallback((token, profile) => {
    saveUserSession(token, profile);
    setUserSession({ token, profile });
  }, []);

  const logoutUserSession = useCallback(async () => {
    let serverLogoutOk = false;
    let detail = '';
    try {
      const res = await uberApi.logoutUser();
      serverLogoutOk = res.status === 200;
      detail = res.data?.message || 'Logged out on server and cleared local session.';
    } catch (err) {
      detail =
        'Local session cleared. Note: server-side cookie blacklisting could not complete because the browser did not attach the cross-origin HTTP cookie (backend /user/logout requires req.cookies.token).';
      if (err?.status && err.status !== 500) {
        detail = `Local session cleared (${err.message}).`;
      }
    } finally {
      clearUserSession();
      setUserSession({ token: '', profile: null });
    }
    return { serverLogoutOk, detail };
  }, []);

  const setAuthenticatedCaptain = useCallback((token, profile) => {
    saveCaptainSession(token, profile);
    setCaptainSession({ token, profile });
  }, []);

  const logoutCaptainSession = useCallback(async () => {
    let serverLogoutOk = false;
    let detail = '';
    try {
      const res = await uberApi.logoutCaptain();
      serverLogoutOk = res.status === 200;
      detail = res.data?.message || 'Logged out on server and cleared local session.';
    } catch (err) {
      detail =
        'Local session cleared. Note: server-side cookie blacklisting could not complete because the browser did not attach the cross-origin HTTP cookie (backend /captain/logout requires req.cookies.token).';
      if (err?.status && err.status !== 500) {
        detail = `Local session cleared (${err.message}).`;
      }
    } finally {
      clearCaptainSession();
      setCaptainSession({ token: '', profile: null });
    }
    return { serverLogoutOk, detail };
  }, []);

  const clearActivities = useCallback(() => setActivities([]), []);

  return (
    <AppContext.Provider
      value={{
        apiBaseUrl: API_BASE_URL,
        gatewayHealth,
        checkHealth,
        observedServices,
        userSession,
        setAuthenticatedUser,
        logoutUserSession,
        captainSession,
        setAuthenticatedCaptain,
        logoutCaptainSession,
        currentRide,
        setCurrentRide,
        incomingRide,
        setIncomingRide,
        acceptedRideNotification,
        setAcceptedRideNotification,
        activities,
        clearActivities,
        toast,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
