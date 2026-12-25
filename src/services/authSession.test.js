import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, getAuthToken, getStoredUser, hasStoredSession, saveSessionUser } from './authSession';

const createStorage = () => {
    const data = new Map();
    return {
        getItem: (key) => (data.has(key) ? data.get(key) : null),
        setItem: (key, value) => data.set(key, String(value)),
        removeItem: (key) => data.delete(key),
    };
};

const user = { username: 'fed.admin', role: 'FEDERACION', token: 'jwt-123' };

describe('authSession', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', createStorage());
        vi.stubGlobal('window', {});
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it('modo actual: guarda el token y lo devuelve para el header Bearer', () => {
        vi.stubEnv('VITE_AUTH_COOKIE_ONLY', 'false');

        saveSessionUser(user);

        expect(getStoredUser().token).toBe('jwt-123');
        expect(getAuthToken()).toBe('jwt-123');
    });

    it('modo solo cookie: no guarda el token en localStorage', () => {
        vi.stubEnv('VITE_AUTH_COOKIE_ONLY', 'true');
        localStorage.setItem('token', 'token-viejo');

        saveSessionUser(user);

        expect(getStoredUser()).toEqual({ username: 'fed.admin', role: 'FEDERACION' });
        expect(localStorage.getItem('token')).toBeNull();
        expect(getAuthToken()).toBeNull();
        expect(hasStoredSession()).toBe(true);
    });

    it('modo solo cookie: la app nativa sigue usando Bearer', () => {
        vi.stubEnv('VITE_AUTH_COOKIE_ONLY', 'true');
        vi.stubGlobal('window', { Capacitor: { getPlatform: () => 'android' } });

        saveSessionUser(user);

        expect(getAuthToken()).toBe('jwt-123');
    });

    it('clearSession borra usuario y token legacy', () => {
        saveSessionUser(user);
        localStorage.setItem('token', 'legacy');

        clearSession();

        expect(getStoredUser()).toBeNull();
        expect(hasStoredSession()).toBe(false);
    });
});
