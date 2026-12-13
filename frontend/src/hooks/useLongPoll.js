import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Controlled long-polling hook without runaway infinite loops.
 * Supports explicit Start / Stop, clean unmount abort, and clean HTTP 204 timeout handling.
 */
export function useLongPoll(pollFn) {
  const [isListening, setIsListening] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Idle');
  const [lastTimeout, setLastTimeout] = useState(false);
  const [error, setError] = useState('');
  const controllerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (controllerRef.current) {
        controllerRef.current.abort();
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    if (mountedRef.current) {
      setIsListening(false);
      setStatusMessage('Stopped by operator');
    }
  }, []);

  const start = useCallback(
    async (...args) => {
      if (controllerRef.current) {
        controllerRef.current.abort();
      }
      const controller = new AbortController();
      controllerRef.current = controller;

      setIsListening(true);
      setLastTimeout(false);
      setError('');
      setStatusMessage('Listening (30s long-poll window)...');

      try {
        const res = await pollFn(controller.signal, ...args);
        if (!mountedRef.current) return null;

        if (res.status === 204) {
          setLastTimeout(true);
          setStatusMessage('No event arrived within 30s (HTTP 204). Click Start Listening to wait again.');
          setIsListening(false);
          controllerRef.current = null;
          return { status: 204, data: null };
        }

        setStatusMessage('Event received');
        setIsListening(false);
        controllerRef.current = null;
        return res;
      } catch (err) {
        if (!mountedRef.current) return null;
        setIsListening(false);
        controllerRef.current = null;

        if (err?.isAborted) {
          setStatusMessage('Stopped');
          return null;
        }

        const msg = err?.message || 'Long-poll request failed.';
        setError(msg);
        setStatusMessage('Failed');
        throw err;
      }
    },
    [pollFn]
  );

  return { isListening, statusMessage, lastTimeout, error, start, stop };
}
