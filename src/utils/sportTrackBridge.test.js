import { describe, expect, it } from 'vitest';
import { canOpenSportTrack } from './sportTrackBridge';

describe('acceso al logo de SportTrack', () => {
    it('muestra el salto en Pack Dúo y lo oculta en planes solo SIGDEF', () => {
        expect(canOpenSportTrack({ role: 'FEDERACION', plan: { id: 9 } })).toBe(true);
        expect(canOpenSportTrack({ role: 'CLUB', plan: { id: 7 } })).toBe(true);
        expect(canOpenSportTrack({ role: 'FEDERACION', plan: { id: 3 } })).toBe(false);
        expect(canOpenSportTrack({ role: 'FEDERACION', plan: { id: 1 } })).toBe(false);
    });

    it('SuperAdmin siempre puede abrir SportTrack', () => {
        expect(canOpenSportTrack({ role: 'SUPERADMIN' })).toBe(true);
    });
});
