type SessionInvalidatedListener = () => void;

let sessionGeneration = 0;
const invalidatedListeners = new Set<SessionInvalidatedListener>();

export function getSessionGeneration() {
  return sessionGeneration;
}

export function beginAuthSession() {
  sessionGeneration += 1;
  return sessionGeneration;
}

export function isCurrentAuthSession(generation: number) {
  return generation === sessionGeneration;
}

export function invalidateAuthSession() {
  sessionGeneration += 1;
  invalidatedListeners.forEach((listener) => listener());
}

export function subscribeToSessionInvalidation(listener: SessionInvalidatedListener) {
  invalidatedListeners.add(listener);
  return () => {
    invalidatedListeners.delete(listener);
  };
}
