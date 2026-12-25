const USER_KEY = 'user';
const LEGACY_TOKEN_KEY = 'token';

const isNativeApp = () =>
    typeof window !== 'undefined'
    && !!window.Capacitor
    && window.Capacitor.getPlatform() !== 'web';

/**
 * En web con VITE_AUTH_COOKIE_ONLY=true el JWT viaja solo en la cookie HttpOnly del API.
 * Requiere que el API comparta dominio con el front (ej. api.sigdef.pro); la app nativa sigue con Bearer.
 */
export const isCookieOnlySession = () =>
    import.meta.env.VITE_AUTH_COOKIE_ONLY === 'true' && !isNativeApp();

export const getStoredUser = () => {
    try {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

export const getAuthToken = () => {
    if (isCookieOnlySession()) return null;
    const user = getStoredUser();
    return user?.token || user?.Token || localStorage.getItem(LEGACY_TOKEN_KEY) || null;
};

export const hasStoredSession = () => !!getStoredUser() || !!localStorage.getItem(LEGACY_TOKEN_KEY);

export const toSessionUser = (user) => {
    if (!user || !isCookieOnlySession()) return user;
    const { token: _token, Token: _Token, ...rest } = user;
    return rest;
};

export const saveSessionUser = (user) => {
    localStorage.setItem(USER_KEY, JSON.stringify(toSessionUser(user)));
    if (isCookieOnlySession()) localStorage.removeItem(LEGACY_TOKEN_KEY);
};

export const clearSession = () => {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
};
