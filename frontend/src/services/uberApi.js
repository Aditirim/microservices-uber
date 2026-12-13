import { apiRequest } from './apiClient';

export const uberApi = {
  getHealth() {
    return apiRequest('/health', { method: 'GET', timeoutMs: 8000, note: 'Gateway health check' });
  },

  // User endpoints
  registerUser(payload) {
    return apiRequest('/user/register', { method: 'POST', body: payload, note: 'User registration' });
  },
  loginUser(payload) {
    return apiRequest('/user/login', { method: 'POST', body: payload, note: 'User login' });
  },
  getUserProfile(token) {
    return apiRequest('/user/profile', { method: 'GET', token, note: 'Fetch user profile' });
  },
  logoutUser() {
    return apiRequest('/user/logout', {
      method: 'GET',
      credentials: 'include',
      note: 'User logout (cookie-based)',
    });
  },
  waitAcceptedRide(token, signal) {
    return apiRequest('/user/accepted-ride', {
      method: 'GET',
      token,
      timeoutMs: 35000,
      signal,
      note: 'Long-poll RabbitMQ ride-accepted',
    });
  },

  // Captain endpoints
  registerCaptain(payload) {
    return apiRequest('/captain/register', { method: 'POST', body: payload, note: 'Captain registration' });
  },
  loginCaptain(payload) {
    return apiRequest('/captain/login', { method: 'POST', body: payload, note: 'Captain login' });
  },
  getCaptainProfile(token) {
    return apiRequest('/captain/profile', { method: 'GET', token, note: 'Fetch captain profile' });
  },
  logoutCaptain() {
    return apiRequest('/captain/logout', {
      method: 'GET',
      credentials: 'include',
      note: 'Captain logout (cookie-based)',
    });
  },
  toggleCaptainAvailability(token) {
    return apiRequest('/captain/toggle-availability', {
      method: 'PATCH',
      token,
      note: 'Toggle captain availability',
    });
  },
  waitNewRide(token, signal) {
    return apiRequest('/captain/new-ride', {
      method: 'GET',
      token,
      timeoutMs: 35000,
      signal,
      note: 'Long-poll RabbitMQ new-ride',
    });
  },

  // Ride endpoints
  createRide(token, payload) {
    return apiRequest('/ride/create-ride', {
      method: 'POST',
      token,
      body: payload,
      note: 'Create ride & publish new-ride',
    });
  },
  acceptRide(token, rideId) {
    return apiRequest(`/ride/accept-ride?rideId=${encodeURIComponent(rideId)}`, {
      method: 'PUT',
      token,
      note: 'Accept ride & publish ride-accepted',
    });
  },
};
