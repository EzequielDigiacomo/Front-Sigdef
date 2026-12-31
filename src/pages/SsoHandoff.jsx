import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const homeForRole = (role) => {
    if (role === 'CLUB') return '/club';
    if (role === 'SUPERADMIN') return '/superadmin';
    return '/dashboard';
};

// El código es de un solo uso. En desarrollo React remonta el efecto: reutilizar la misma promesa evita canjearlo dos veces.
let pendingExchange = null;
const exchangeHandoffOnce = (loginWithHandoff, code) => {
    if (!pendingExchange || pendingExchange.code !== code) {
        pendingExchange = { code, promise: loginWithHandoff(code) };
    }
    return pendingExchange.promise;
};

const SsoHandoff = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { loginWithHandoff } = useAuth();
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        const code = (searchParams.get('code') || '').trim();

        const openSession = async () => {
            if (!code) {
                setError('El acceso desde SportTrack no es válido.');
                return;
            }

            try {
                const loggedUser = await exchangeHandoffOnce(loginWithHandoff, code);
                if (cancelled) return;
                navigate(homeForRole(loggedUser?.role), { replace: true });
            } catch (err) {
                if (cancelled) return;
                setError(err?.message || 'No se pudo abrir SIGDEF con la sesión de SportTrack.');
            }
        };

        openSession();
        return () => {
            cancelled = true;
        };
    }, [searchParams, loginWithHandoff, navigate]);

    return (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0b1220',
            color: '#f8fafc',
            padding: '2rem',
            textAlign: 'center',
        }}>
            <div>
                <p style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                    {error ? 'No se pudo ingresar' : 'Abriendo SIGDEF…'}
                </p>
                {error && (
                    <>
                        <p style={{ margin: '0.75rem 0 1.25rem', color: '#cbd5e1' }}>{error}</p>
                        <button
                            type="button"
                            onClick={() => navigate('/login', { replace: true })}
                            style={{
                                padding: '0.7rem 1.1rem',
                                borderRadius: '8px',
                                border: '1px solid rgba(255,255,255,0.2)',
                                background: '#1e293b',
                                color: '#f8fafc',
                                cursor: 'pointer',
                            }}
                        >
                            Ir al login
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};

export default SsoHandoff;
