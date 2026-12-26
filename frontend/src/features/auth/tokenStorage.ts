const refreshTokenKey = 'mcrms.refresh-token';

let accessToken: string | null = null;

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token: string) {
  accessToken = token;
}

export function getRefreshToken() {
  try {
    return sessionStorage.getItem(refreshTokenKey);
  } catch {
    return null;
  }
}

export function setRefreshToken(token: string) {
  try {
    sessionStorage.setItem(refreshTokenKey, token);
  } catch {
    // Session storage may be unavailable in a privacy-restricted browser.
  }
}

export function clearAuthTokens() {
  accessToken = null;
  try {
    sessionStorage.removeItem(refreshTokenKey);
  } catch {
    // There is no durable token to clear when storage is unavailable.
  }
}
