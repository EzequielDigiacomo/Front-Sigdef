import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const DEFAULT_BECA_1 = 'ENARD';
export const DEFAULT_BECA_2 = 'SDN';

const normalizeLabel = (value, fallback) => {
    const trimmed = String(value ?? '').trim();
    return trimmed || fallback;
};

const normalizeTarifa = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : 0;
};

const extractConfig = (data) => ({
    nombreBeca1: normalizeLabel(data?.nombreBeca1 ?? data?.NombreBeca1, DEFAULT_BECA_1),
    nombreBeca2: normalizeLabel(data?.nombreBeca2 ?? data?.NombreBeca2, DEFAULT_BECA_2),
    tarifaAtleta: normalizeTarifa(data?.tarifaAtleta ?? data?.TarifaAtleta),
    tarifaClub: normalizeTarifa(data?.tarifaClub ?? data?.TarifaClub),
});

const DEFAULT_CONFIG = {
    nombreBeca1: DEFAULT_BECA_1,
    nombreBeca2: DEFAULT_BECA_2,
    tarifaAtleta: 0,
    tarifaClub: 0,
};

// Cache en memoria por idFederacion (clave 'default' si no se especifica)
const configCache = new Map();
const inflightRequests = new Map();
const listeners = new Set();

const cacheKeyFor = (fedId) => {
    const n = Number(fedId);
    return Number.isFinite(n) && n > 0 ? String(n) : 'default';
};

const emitUpdate = (key, config) => {
    listeners.forEach((fn) => {
        try {
            fn(key, config);
        } catch {
            /* ignorar listener */
        }
    });
};

/**
 * Actualiza inmediatamente la caché cuando el usuario edita la configuración
 * de su federación en FederacionDetalles, para que toda la app lo refleje sin recargar.
 */
export const updateFederacionConfigCache = (fedId, data) => {
    const key = cacheKeyFor(fedId);
    const config = extractConfig(data);
    configCache.set(key, config);
    configCache.set('default', config);
    emitUpdate(key, config);
    if (key !== 'default') {
        emitUpdate('default', config);
    }
    return config;
};

const fetchFederacionConfig = async (fedId) => {
    const key = cacheKeyFor(fedId);
    if (configCache.has(key)) return configCache.get(key);
    if (inflightRequests.has(key)) return inflightRequests.get(key);

    const promise = (async () => {
        try {
            let data = null;
            if (key !== 'default') {
                data = await api.get(`/Federaciones/${key}`, { silentErrors: true, skipAudit: true });
            } else {
                const res = await api.get('/Federaciones', { silentErrors: true, skipAudit: true });
                if (Array.isArray(res) && res.length > 0) {
                    data = res[0];
                } else if (res && (res.id || res.idFederacion)) {
                    data = res;
                }
            }

            const config = data ? extractConfig(data) : DEFAULT_CONFIG;
            configCache.set(key, config);
            const resolvedId = data?.idFederacion ?? data?.IdFederacion ?? data?.id;
            if (resolvedId) {
                configCache.set(String(resolvedId), config);
            }
            emitUpdate(key, config);
            return config;
        } catch {
            return DEFAULT_CONFIG;
        } finally {
            inflightRequests.delete(key);
        }
    })();

    inflightRequests.set(key, promise);
    return promise;
};

/**
 * Devuelve la configuración personalizable de la federación actual (p. ej. nombres de becas).
 * Funciona para SuperAdmin (pasando fedId de la ruta), Admin de Federación y Club.
 */
export default function useFederacionConfig(fedIdOverride = null) {
    const { user } = useAuth();
    const effectiveFedId = fedIdOverride || user?.idFederacion || null;
    const key = cacheKeyFor(effectiveFedId);

    const [config, setConfig] = useState(() => configCache.get(key) || DEFAULT_CONFIG);

    useEffect(() => {
        let active = true;

        if (configCache.has(key)) {
            setConfig(configCache.get(key));
        } else {
            fetchFederacionConfig(effectiveFedId).then((loaded) => {
                if (active && loaded) setConfig(loaded);
            });
        }

        const onUpdate = (updatedKey, nextConfig) => {
            if (active && updatedKey === key) {
                setConfig(nextConfig);
            }
        };
        listeners.add(onUpdate);

        return () => {
            active = false;
            listeners.delete(onUpdate);
        };
    }, [key, effectiveFedId]);

    return {
        ...config,
        labelBecado1: `Becado ${config.nombreBeca1}`,
        labelBecado2: `Becado ${config.nombreBeca2}`,
    };
}
