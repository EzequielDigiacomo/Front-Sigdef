import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import notify from '../../services/notify';
import { canOpenSportTrack, sportTrackHandoffUrl } from '../../utils/sportTrackBridge';

const BrandLogos = ({ sigdef }) => {
    const { user } = useAuth();
    const [opening, setOpening] = useState(false);
    const showSportTrack = canOpenSportTrack(user);

    const openSportTrack = async () => {
        if (opening) return;
        setOpening(true);
        try {
            const result = await api.post('/auth/handoff', { target: 'sporttrack' });
            const code = result?.code || result?.Code;
            if (!code) {
                throw new Error('No se pudo preparar el acceso a SportTrack.');
            }
            window.location.assign(sportTrackHandoffUrl(code));
        } catch (error) {
            const message = error?.status === 404
                ? 'Todavía no se pudo abrir SportTrack. El servidor necesita la actualización del acceso directo.'
                : (error?.message || 'No se pudo abrir SportTrack con tu sesión.');
            notify.error(message);
            setOpening(false);
        }
    };

    return (
        <div className="brand-pair">
            {sigdef}
            {showSportTrack && (
                <button
                    type="button"
                    className="brand-sporttrack-btn"
                    onClick={openSportTrack}
                    disabled={opening}
                    title="Abrir SportTrack con tu sesión"
                    aria-label="Abrir SportTrack con tu sesión"
                >
                    <img src="/logo_sporttrack.png" alt="" className="brand-sporttrack-img" />
                    <span className="brand-sporttrack-label">SportTrack</span>
                </button>
            )}
        </div>
    );
};

export default BrandLogos;
