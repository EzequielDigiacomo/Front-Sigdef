import { describe, expect, it } from 'vitest';
import { canAccessSigdef, canAccessSportTrack, canAccessDashboardClub, normalizePlan } from './planHelpers';

describe('acceso por plan', () => {
    it.each([
        [1, true, false],
        [3, true, false],
        [4, false, true],
        [6, false, true],
        [7, true, true],
        [9, true, true],
    ])('plan %i: SIGDEF=%s, SportTrack=%s', (id, sigdef, sporttrack) => {
        expect(canAccessSigdef({ id })).toBe(sigdef);
        expect(canAccessSportTrack({ id })).toBe(sporttrack);
    });

    it('sin plan no da acceso a ningún sistema', () => {
        expect(canAccessSigdef(null)).toBe(false);
        expect(canAccessSportTrack(undefined)).toBe(false);
    });

    it('el id del plan manda sobre flags enviados por el cliente', () => {
        expect(canAccessSigdef({ id: 4, accesoSigdef: true })).toBe(false);
    });

    it('sin id, deduce el acceso por el nombre del plan', () => {
        expect(canAccessSigdef({ nombre: 'Pack Dúo (M)' })).toBe(true);
        expect(canAccessSigdef({ nombre: 'SportTrack (S)' })).toBe(false);
    });

    it('el dashboard de club solo está en planes M y L de SIGDEF', () => {
        expect(canAccessDashboardClub({ id: 1 })).toBe(false);
        expect(canAccessDashboardClub({ id: 2 })).toBe(true);
        expect(normalizePlan({ Id: 3, Nombre: 'SIGDEF (L)' }).permitirCargaImagenes).toBe(true);
    });
});
