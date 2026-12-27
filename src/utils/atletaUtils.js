import { getClubId } from './apiHelpers';

/** Id del participante/atleta para la API SIGDEF (PUT /Atleta/{id}). */
export const getParticipanteId = (atleta) =>
    atleta?.participanteId ??
    atleta?.ParticipanteId ??
    atleta?.idPersona ??
    atleta?.IdPersona ??
    null;

/** Payload esperado por AtletaCreateDto en PUT /api/Atleta/{id}. */
export const buildAtletaUpdatePayload = (atleta, overrides = {}) => {
    const participanteId = getParticipanteId(atleta);
    return {
        participanteId,
        idClub: getClubId(atleta),
        estadoPago: atleta?.estadoPago ?? atleta?.EstadoPago ?? 0,
        perteneceSeleccion: atleta?.perteneceSeleccion ?? atleta?.PerteneceSeleccion ?? false,
        categoria: atleta?.categoria ?? atleta?.Categoria ?? null,
        becadoEnard: atleta?.becadoEnard ?? atleta?.BecadoEnard ?? false,
        becadoSdn: atleta?.becadoSdn ?? atleta?.BecadoSdn ?? false,
        montoBeca: atleta?.montoBeca ?? atleta?.MontoBeca ?? 0,
        presentoAptoMedico: atleta?.presentoAptoMedico ?? atleta?.PresentoAptoMedico ?? false,
        fechaAptoMedico: atleta?.fechaAptoMedico ?? atleta?.FechaAptoMedico ?? null,
        fechaVencimientoApto: atleta?.fechaVencimientoApto ?? atleta?.FechaVencimientoApto ?? null,
        fechaCreacion: atleta?.fechaCreacion ?? atleta?.FechaCreacion ?? new Date().toISOString(),
        ...overrides,
    };
};

const digitsOnly = (v) => String(v ?? '').replace(/\D/g, '');

export const formatSecondaryRolesLabel = (meta) => {
    const { esDelegado, esTutor, esEntrenador } = meta || {};
    return [
        esDelegado ? 'Delegado' : null,
        esTutor ? 'Tutor' : null,
        esEntrenador ? 'Entrenador' : null,
    ]
        .filter(Boolean)
        .join(' / ');
};

/**
 * Resuelve si el atleta también es Delegado, Tutor o Entrenador.
 * Usa los flags del DTO del backend y, si vienen en false/ausentes, aplica fallback
 * contra /Auth/usuarios (incluyendo match por DNI/username), /Tutor/{id} y /Entrenador/{id}.
 */
export const resolveAtletaSecondaryRoles = async (apiClient, opts) => {
    const { id, documento, data } = opts || {};
    const estadoFichaje = Number(data?.estadoFichaje ?? data?.EstadoFichaje ?? 0);
    const dadoDeBaja = Boolean(data?.dadoDeBaja ?? data?.DadoDeBaja) || estadoFichaje === 4;
    let esDelegado = Boolean(data?.esDelegado ?? data?.EsDelegado);
    let esTutor = Boolean(data?.esTutor ?? data?.EsTutor);
    let esEntrenador = Boolean(data?.esEntrenador ?? data?.EsEntrenador);

    if (esDelegado || esTutor || esEntrenador || !apiClient) {
        return { esDelegado, esTutor, esEntrenador, dadoDeBaja };
    }

    const numId = Number(id ?? getParticipanteId(data));
    const docDigits = digitsOnly(
        documento ??
            data?.documento ??
            data?.Documento ??
            data?.participante?.documento ??
            data?.Participante?.Documento ??
            data?.participante?.dni ??
            data?.Participante?.Dni
    );

    const [usuariosRes, tutorRes, entrenadorRes] = await Promise.all([
        apiClient.get('/Auth/usuarios', { silentErrors: true, skipAudit: true }).catch(() => null),
        Number.isFinite(numId) && numId > 0
            ? apiClient.get(`/Tutor/${numId}`, { silentErrors: true, skipAudit: true }).catch(() => null)
            : Promise.resolve(null),
        Number.isFinite(numId) && numId > 0
            ? apiClient.get(`/Entrenador/${numId}`, { silentErrors: true, skipAudit: true }).catch(() => null)
            : Promise.resolve(null),
    ]);

    if (Array.isArray(usuariosRes)) {
        esDelegado = usuariosRes.some((u) => {
            const rol = String(u.rolFederacion ?? u.RolFederacion ?? u.rol ?? u.Rol ?? '').toLowerCase();
            if (rol !== 'club') return false;
            const uPid = Number(u.participanteId ?? u.ParticipanteId);
            if (Number.isFinite(numId) && numId > 0 && Number.isFinite(uPid) && uPid === numId) {
                return true;
            }
            if (docDigits.length >= 6) {
                const uDni = digitsOnly(u.dni ?? u.Dni ?? u.documento ?? u.Documento);
                const uUser = digitsOnly(u.username ?? u.Username);
                if (uDni === docDigits || uUser === docDigits) return true;
            }
            return false;
        });
    }

    if (tutorRes && (tutorRes.participanteId || tutorRes.ParticipanteId || tutorRes.idPersona || tutorRes.tipoTutor || tutorRes.TipoTutor)) {
        esTutor = true;
    }
    if (entrenadorRes && (entrenadorRes.participanteId || entrenadorRes.ParticipanteId || entrenadorRes.idPersona)) {
        esEntrenador = true;
    }

    return { esDelegado, esTutor, esEntrenador, dadoDeBaja };
};
