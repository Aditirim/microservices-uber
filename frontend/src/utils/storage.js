const KEYS = {
  userToken: 'uber_user_token',
  userProfile: 'uber_user_profile',
  captainToken: 'uber_captain_token',
  captainProfile: 'uber_captain_profile',
};

function safeParse(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function loadUserSession() {
  return {
    token: sessionStorage.getItem(KEYS.userToken) || '',
    profile: safeParse(sessionStorage.getItem(KEYS.userProfile)),
  };
}

export function saveUserSession(token, profile) {
  if (token) {
    sessionStorage.setItem(KEYS.userToken, token);
  }
  if (profile) {
    sessionStorage.setItem(KEYS.userProfile, JSON.stringify(profile));
  }
}

export function clearUserSession() {
  sessionStorage.removeItem(KEYS.userToken);
  sessionStorage.removeItem(KEYS.userProfile);
}

export function loadCaptainSession() {
  return {
    token: sessionStorage.getItem(KEYS.captainToken) || '',
    profile: safeParse(sessionStorage.getItem(KEYS.captainProfile)),
  };
}

export function saveCaptainSession(token, profile) {
  if (token) {
    sessionStorage.setItem(KEYS.captainToken, token);
  }
  if (profile) {
    sessionStorage.setItem(KEYS.captainProfile, JSON.stringify(profile));
  }
}

export function clearCaptainSession() {
  sessionStorage.removeItem(KEYS.captainToken);
  sessionStorage.removeItem(KEYS.captainProfile);
}
