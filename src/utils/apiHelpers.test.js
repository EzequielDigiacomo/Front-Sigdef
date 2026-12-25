import { describe, expect, it } from 'vitest';
import { getClubId, normalizeClubIdFields, sameClubId, withFederationScope } from './apiHelpers';

describe('normalizeClubIdFields', () => {
    it('unifica IdClub, clubId y ClubId en idClub', () => {
        expect(normalizeClubIdFields({ IdClub: '5', nombre: 'A' })).toEqual({ idClub: 5, nombre: 'A' });
        expect(normalizeClubIdFields({ clubId: 7 })).toEqual({ idClub: 7 });
        expect(normalizeClubIdFields({ ClubId: 0 })).toEqual({});
    });

    it('normaliza objetos anidados y arrays', () => {
        const data = [{ atleta: { ClubId: 3 } }];
        expect(normalizeClubIdFields(data)).toEqual([{ atleta: { idClub: 3 } }]);
    });
});

describe('getClubId y sameClubId', () => {
    it('ignora ids inválidos', () => {
        expect(getClubId({ idClub: 0 })).toBeNull();
        expect(getClubId({ idClub: 'abc' })).toBeNull();
    });

    it('solo usa id/Id cuando se permite explícitamente', () => {
        expect(getClubId({ id: 4 })).toBeNull();
        expect(getClubId({ id: 4 }, { allowBareId: true })).toBe(4);
    });

    it('nunca considera iguales dos clubes sin id', () => {
        expect(sameClubId({}, {})).toBe(false);
        expect(sameClubId({ idClub: 2 }, { idClub: '2' })).toBe(true);
    });
});

describe('withFederationScope', () => {
    it('agrega el id de federación escapado', () => {
        expect(withFederationScope('/Atletas', 3)).toBe('/Atletas?idFederacion=3');
        expect(withFederationScope('/Atletas?page=1', '1&x=2')).toBe('/Atletas?page=1&idFederacion=1%26x%3D2');
        expect(withFederationScope('/Atletas', null)).toBe('/Atletas');
    });
});
