import { canAccessSportTrack } from './planHelpers';

export const SPORTTRACK_APP_URL = (
    import.meta.env.VITE_SPORTTRACK_URL || 'https://sporttrack.pro'
).replace(/\/$/, '');

export const canOpenSportTrack = (user) => {
    if (!user) return false;
    const role = String(user.role || user.rol || user.RolFederacion || '').toUpperCase();
    if (role === 'SUPERADMIN') return true;
    return canAccessSportTrack(user.plan || user.Plan);
};

export const sportTrackHandoffUrl = (code) =>
    `${SPORTTRACK_APP_URL}/sso?code=${encodeURIComponent(code)}`;
