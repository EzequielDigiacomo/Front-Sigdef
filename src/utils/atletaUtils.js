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

const tieneFlagsDeRol = (data) => Boolean(
    data && (
        'esDelegado' in data || 'EsDelegado' in data
        || 'esTutor' in data || 'EsTutor' in data
        || 'esEntrenador' in data || 'EsEntrenador' in data
    )
);

/**
 * Resuelve si el atleta también es Delegado, Tutor o Entrenador.
 * El listado y el detalle ya traen esos flags. No consulta /Tutor/{id} ni /Entrenador/{id}:
 * si la persona no tiene ese rol, el API responde 404 y el navegador lo muestra en consola.
 */
export const resolveAtletaSecondaryRoles = async (apiClient, opts) => {
    const { id, documento, data } = opts || {};
    const estadoFichaje = Number(data?.estadoFichaje ?? data?.EstadoFichaje ?? 0);
    const dadoDeBaja = Boolean(data?.dadoDeBaja ?? data?.DadoDeBaja) || estadoFichaje === 4;
    let esDelegado = Boolean(data?.esDelegado ?? data?.EsDelegado);
    const esTutor = Boolean(data?.esTutor ?? data?.EsTutor);
    const esEntrenador = Boolean(data?.esEntrenador ?? data?.EsEntrenador);

    if (tieneFlagsDeRol(data) || esDelegado || esTutor || esEntrenador || !apiClient) {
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

    const usuariosRes = await apiClient.get('/Auth/usuarios', { silentErrors: true, skipAudit: true }).catch(() => null);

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

    return { esDelegado, esTutor, esEntrenador, dadoDeBaja };
};
