const SURNAME_PARTICLES = new Set([
    'de', 'del', 'la', 'las', 'los', 'san', 'santa',
    'da', 'das', 'do', 'dos', 'di', 'du', 'van', 'von', 'mc', 'mac'
]);

const EMPTY_PLACEHOLDERS = new Set(['-', '—', '–', 'n/a', 'sin nombre', 'desconocido']);

function cleanVal(value) {
    if (value === null || value === undefined) return '';
    const str = String(value).trim().replace(/\s+/g, ' ');
    if (!str) return '';
    if (EMPTY_PLACEHOLDERS.has(str.toLowerCase())) return '';
    return str;
}

/**
 * Divide un nombre completo en { nombre, apellido }.
 * Respeta formato "Apellido, Nombre" y partículas de apellidos compuestos ("De La Cruz", "Del Valle", etc.).
 */
export function splitFullName(fullName) {
    const raw = cleanVal(fullName);
    if (!raw) return { nombre: '', apellido: '' };

    // Formato "Apellido, Nombre"
    if (raw.includes(',')) {
        const [ap, nom] = raw.split(',').map((s) => cleanVal(s));
        return { nombre: nom || '', apellido: ap || '' };
    }

    const tokens = raw.split(' ');
    if (tokens.length === 1) {
        return { nombre: tokens[0], apellido: '' };
    }
    if (tokens.length === 2) {
        return { nombre: tokens[0], apellido: tokens[1] };
    }

    // 3+ palabras: incluimos partículas inmediatamente anteriores al último token como parte del apellido
    let surnameStart = tokens.length - 1;
    while (surnameStart > 1 && SURNAME_PARTICLES.has(tokens[surnameStart - 1].toLowerCase())) {
        surnameStart--;
    }

    return {
        nombre: tokens.slice(0, surnameStart).join(' '),
        apellido: tokens.slice(surnameStart).join(' ')
    };
}

/**
 * Extrae { nombre, apellido } de cualquier DTO/objeto de persona del sistema.
 * Prioriza campos separados del backend y usa splitFullName como fallback si solo vino nombrePersona/nombreCompleto.
 */
export function getPersonNameParts(item, fullNameFallback = null) {
    if (!item || typeof item !== 'object') {
        return splitFullName(fullNameFallback || item || '');
    }

    // 1. Campos explícitos en el objeto raíz
    const directNombre = cleanVal(item.nombre ?? item.Nombre);
    const directApellido = cleanVal(item.apellido ?? item.Apellido);
    if (directApellido) {
        return { nombre: directNombre, apellido: directApellido };
    }

    // 2. Objeto anidado participante / persona
    const nested = item.participante || item.Participante || item.persona || item.Persona;
    if (nested && typeof nested === 'object') {
        const nestedNombre = cleanVal(nested.nombre ?? nested.Nombre);
        const nestedApellido = cleanVal(nested.apellido ?? nested.Apellido);
        if (nestedApellido) {
            return { nombre: nestedNombre, apellido: nestedApellido };
        }
        const nestedFull = cleanVal(nested.nombreCompleto ?? nested.NombreCompleto) || nestedNombre;
        if (nestedFull) {
            return splitFullName(nestedFull);
        }
    }

    // 3. Campos con prefijo atleta
    const atletaApellido = cleanVal(item.apellidoAtleta ?? item.ApellidoAtleta ?? item.atletaApellido ?? item.AtletaApellido);
    if (atletaApellido) {
        const atletaNombre = cleanVal(item.nombreAtleta ?? item.NombreAtleta ?? item.atletaNombre ?? item.AtletaNombre);
        return { nombre: atletaNombre, apellido: atletaApellido };
    }

    // 4. Primer valor válido entre todos los campos posibles de nombre completo
    const candidates = [
        fullNameFallback,
        item.nombrePersona,
        item.NombrePersona,
        item.nombreCompleto,
        item.NombreCompleto,
        item.participanteNombre,
        item.ParticipanteNombre,
        item.atletaNombre,
        item.AtletaNombre,
        item.nombreAtleta,
        item.NombreAtleta,
        item.nombreTutor,
        item.NombreTutor,
        item.nombreEntrenador,
        item.NombreEntrenador,
        item.nombreUsuario,
        item.NombreUsuario,
        directNombre
    ];

    for (const candidate of candidates) {
        const cleaned = cleanVal(candidate);
        if (cleaned) {
            return splitFullName(cleaned);
        }
    }

    return { nombre: '', apellido: '' };
}

export function getPersonNombre(item, fallbackFullName = null) {
    return getPersonNameParts(item, fallbackFullName).nombre;
}

export function getPersonApellido(item, fallbackFullName = null) {
    return getPersonNameParts(item, fallbackFullName).apellido;
}

export const PERSON_NAME_SORT_ACCESSORS = {
    nombre: (row) => getPersonNombre(row),
    apellido: (row) => getPersonApellido(row)
};
