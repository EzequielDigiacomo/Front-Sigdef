import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { jwtDecode } from 'jwt-decode';
import { normalizePlan, canAccessSigdef } from '../utils/planHelpers';
import { getClubId, normalizeClubIdFields } from '../utils/apiHelpers';
import {
    clearSession,
    getStoredUser,
    isCookieOnlySession,
    saveSessionUser,
    toSessionUser,
} from '../services/authSession';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

const isTokenValid = (token) => {
    if (!token || token.startsWith('mock-')) return false;
    try {
        const decoded = jwtDecode(token);
        const currentTime = Date.now() / 1000;
        if (decoded.exp && decoded.exp < currentTime) {
            console.log('Token expirado');
            return false;
        }
        return true;
    } catch (error) {
        console.error('Error validando token:', error);
        return false;
    }
};

/** Acepta id válido (>0); trata 0/null/undefined/'' como ausente. */
const pickPositiveId = (...values) => {
    for (const value of values) {
        if (value == null || value === '') continue;
        const n = Number(value);
        if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
};

const decodeTokenSafe = (token) => {
    try {
        return jwtDecode(token);
    } catch {
        return null;
    }
};

/** Ingiere variantes legacy (JWT/API) y deja solo idClub canónico. */
const resolveClubId = (sources = {}, decoded = null) =>
    getClubId(normalizeClubIdFields({ ...sources }))
    ?? getClubId(normalizeClubIdFields({ ...(decoded || {}) }));

const resolveFederacionId = (sources = {}, decoded = null) =>
    pickPositiveId(
        sources.idFederacion,
        sources.IdFederacion,
        sources.federacionId,
        sources.FederacionId,
        decoded?.FederacionId,
        decoded?.federacionId
    );

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const restoreSession = async () => {
            const parsedUser = getStoredUser();

            if (!parsedUser) {
                setLoading(false);
                return;
            }

            try {
                const cookieOnly = isCookieOnlySession();

                if (!cookieOnly && (!parsedUser.token || !isTokenValid(parsedUser.token))) {
                    clearSession();
                    setLoading(false);
                    return;
                }

                const decoded = cookieOnly ? null : decodeTokenSafe(parsedUser.token);
                let plan = normalizePlan(parsedUser.plan || parsedUser.Plan);
                let me = null;

                try {
                    me = await api.get('/auth/me');
                    plan = normalizePlan(me?.plan || me?.Plan) || plan;
                } catch (meError) {
                    if (meError?.status === 401 || meError?.status === 403) {
                        clearSession();
                        setLoading(false);
                        return;
                    }
                    /* Solo usar cache local si /me falla por red/timeout (ej. API despertando) */
                }

                const idClub = resolveClubId({ ...parsedUser, ...(me || {}) }, decoded);
                const idFederacion = resolveFederacionId({ ...parsedUser, ...(me || {}) }, decoded);
                const clubNombre =
                    me?.clubNombre || me?.ClubNombre || parsedUser.clubNombre || parsedUser.ClubNombre || null;
                const fechaVencimientoPlan =
                    me?.fechaVencimientoPlan || me?.FechaVencimientoPlan
                    || parsedUser.fechaVencimientoPlan || parsedUser.FechaVencimientoPlan
                    || null;

                const restoredUser = {
                    ...parsedUser,
                    plan,
                    idClub,
                    idFederacion,
                    clubNombre,
                    fechaVencimientoPlan,
                };
                delete restoredUser.clubId;
                delete restoredUser.IdClub;
                delete restoredUser.ClubId;

                if (restoredUser.role !== 'SUPERADMIN' && plan && !canAccessSigdef(plan)) {
                    clearSession();
                    setLoading(false);
                    return;
                }

                setUser(toSessionUser(restoredUser));
                saveSessionUser(restoredUser);
            } catch (error) {
                console.error('Error al restaurar sesión:', error);
                clearSession();
            }

            setLoading(false);
        };

        restoreSession();
    }, []);

    const establishSession = useCallback((response) => {
        const {
            token: responseToken,
            Token: responseTokenPascal,
            idPersona,
            username: responseUsername,
            email,
            rol,
            rolFederacion,
            nombre,
            apellido,
            nombreCompleto,
            clubNombre,
            ClubNombre,
        } = response;

        const token = responseToken || responseTokenPascal;
        if (!token) {
            throw new Error('El servidor no devolvió token de autenticación');
        }

        const decoded = decodeTokenSafe(token);
        const jwtRoleClaim =
            decoded?.['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || decoded?.role;
        const roleClaim = jwtRoleClaim || rol || rolFederacion || response.RolFederacion;

        const finalClubId = resolveClubId(response, decoded);
        const finalFederacionId = resolveFederacionId(response, decoded);

        let mappedRole = 'FEDERACION';
        if (roleClaim === 'SUPERADMIN' || roleClaim === 'SuperAdmin') {
            mappedRole = 'SUPERADMIN';
        } else if (roleClaim === 'Club') {
            mappedRole = 'CLUB';
        } else if (roleClaim === 'Federacion' || roleClaim === 'Admin') {
            mappedRole = 'FEDERACION';
        } else if (roleClaim === 'Usuario' && finalClubId) {
            mappedRole = 'CLUB';
        } else if (roleClaim === 'Usuario') {
            mappedRole = 'FEDERACION';
        }

        const plan = normalizePlan(response.plan || response.Plan);

        if (mappedRole !== 'SUPERADMIN' && !canAccessSigdef(plan)) {
            throw new Error(
                plan
                    ? `Tu plan actual (${plan.nombre}) no incluye acceso a SIGDEF. Necesitás un plan SIGDEF o Pack Dúo.`
                    : 'Tu cuenta no tiene un plan SaaS asignado. Contactá al administrador.'
            );
        }

        if (mappedRole === 'CLUB' && !finalClubId) {
            throw new Error(
                'La cuenta de club no tiene un club asociado (IdClub vacío). Pedile al administrador que vincule el usuario al club.'
            );
        }

        const finalNombreCompleto =
            nombreCompleto || (nombre && apellido ? `${nombre} ${apellido}` : nombre || '');

        const loggedUser = {
            username: responseUsername || decoded?.unique_name || decoded?.name,
            token,
            idPersona: idPersona || 0,
            nombreCompleto: finalNombreCompleto,
            email: email || '',
            role: mappedRole,
            idClub: finalClubId,
            idFederacion: finalFederacionId,
            clubNombre: clubNombre || ClubNombre || null,
            plan,
            fechaVencimientoPlan: response.fechaVencimientoPlan || response.FechaVencimientoPlan || null,
        };

        setUser(toSessionUser(loggedUser));
        saveSessionUser(loggedUser);
        return loggedUser;
    }, []);

    const login = async (username, password) => {
        try {
            const response = await api.post('/auth/login', { username, password });
            establishSession(response);
            return true;
        } catch (error) {
            console.error('Error during login:', error);
            throw error;
        }
    };

    const loginWithHandoff = useCallback(async (code) => {
        const response = await api.post('/auth/handoff/exchange', { code });
        return establishSession(response);
    }, [establishSession]);

    const logout = () => {
        console.log('Cerrando sesión...');
        setUser(null);
        clearSession();
        api.post('/auth/logout', {}, { silentErrors: true, skipAudit: true }).catch(() => {});
    };

    const value = {
        user,
        login,
        loginWithHandoff,
        logout,
        isAuthenticated: !!user,
        loading,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
