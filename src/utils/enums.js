
export const CATEGORIA_MAP = {
    1: 'Preinfantil',
    2: 'Infantil',
    3: 'Menores',
    4: 'Cadete',
    5: 'Junior',
    6: 'Sub21',
    7: 'Sub23',
    8: 'Senior',
    9: 'Master A'
};

export const TIPO_BOTE_MAP = {
    0: 'K1',
    1: 'K2',
    2: 'K4',
    3: 'C1',
    4: 'C2',
    5: 'C4'
};

export const CATEGORIA_EDAD_MAP = {
    1: 'Preinfantil (6-9 años)',
    2: 'Infantil (10-11 años)',
    3: 'Menores (12-13 años)',
    4: 'Cadete (14-16 años)',
    5: 'Junior (17-18 años)',
    6: 'Sub21 (18-20 años)',
    7: 'Sub23 (18-22 años)',
    8: 'Senior (18-35 años)',
    9: 'Master A (35+ años)'
};

export const DISTANCIA_REGATA_MAP = {
    1: '200 Metros',
    2: '350 Metros',
    3: '400 Metros',
    4: '500 Metros',
    5: '1000 Metros',
    6: '2 Kilómetros',
    7: '3 Kilómetros',
    8: '5 Kilómetros',
    9: '10 Kilómetros',
    10: '15 Kilómetros',
    11: '22 Kilómetros',
    12: '25 Kilómetros',
    13: '32 Kilómetros'
};

export const DISTANCIA_REGATA_SHORT_MAP = {
    1: '200m',
    2: '350m',
    3: '400m',
    4: '500m',
    5: '1000m',
    6: '2K',
    7: '3K',
    8: '5K',
    9: '10K',
    10: '15K',
    11: '22K',
    12: '25K',
    13: '32K'
};

export const DISTANCIA_REGATA_METROS = {
    1: 200,
    2: 350,
    3: 400,
    4: 500,
    5: 1000,
    6: 2000,
    7: 3000,
    8: 5000,
    9: 10000,
    10: 15000,
    11: 22000,
    12: 25000,
    13: 32000
};

export const ESTADO_PAGO_MAP = {
    0: 'Pendiente',
    1: 'Pagado',
    2: 'Vencido',
    3: 'Parcial'
};

export const ESTADO_PAGO_TRANSACCION_MAP = {
    0: 'Pendiente',
    1: 'Aprobado',
    2: 'Rechazado',
    3: 'Cancelado',
    4: 'Fallido'
};

export const PARENTESCO_MAP = {
    0: 'Padre',
    1: 'Madre',
    2: 'Tutor Legal',
    3: 'Hermano',
    4: 'Abuelo',
    5: 'Abuela',
    6: 'Otro'
};

export const ROL_TIPO_MAP = {
    0: 'Administrador',
    1: 'Presidente Federación',
    2: 'Delegado Club',
    3: 'Entrenador',
    4: 'Atleta',
    5: 'Secretario'
};

export const SEXO_MAP = {
    1: 'Masculino',
    2: 'Femenino',
    3: 'Otro',
    4: 'Prefiero no decir'
};

export const getCategoriaLabel = (value) => {
    if (value === '0' || value === 0 || value == null || value === '') {
        return 'Sin Asignar';
    }
    const key = String(value);
    if (CATEGORIA_MAP[key] || CATEGORIA_MAP[Number(key)]) {
        return CATEGORIA_MAP[key] || CATEGORIA_MAP[Number(key)];
    }

    // Si el valor es un texto (error de datos antiguos), buscar la clave correspondiente
    if (typeof value === 'string') {
        const entry = Object.entries(CATEGORIA_MAP).find(([, label]) => label === value);
        if (entry) {
            return entry[1];
        }
    }

    return 'Desconocido';
};

const normalizeCategoriaKey = (text) =>
    String(text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

const CATEGORIA_NAME_TO_ENUM_ID = {
    preinfantil: 1,
    infantil: 2,
    menor: 3,
    menores: 3,
    cadete: 4,
    junior: 5,
    sub21: 6,
    sub23: 7,
    senior: 8,
    mastera: 9,
};

/** Mapea un nombre del catálogo (ej. "Sub-23", "Pre-Infantil", "Menor", "Senior") al ID del enum SIGDEF (1-9). */
export const mapCategoriaNombreToEnumId = (nombre) => {
    if (!nombre || typeof nombre !== 'string') return null;
    return CATEGORIA_NAME_TO_ENUM_ID[normalizeCategoriaKey(nombre)] ?? null;
};

/** Normaliza id de categoría de selección (1-9) desde string/number. */
export const normalizeCategoriaId = (value) => {
    if (value == null || value === '' || value === '0' || value === 0) return null;
    if (typeof value === 'string' && CATEGORIA_MAP[value] === undefined) {
        const mapped = mapCategoriaNombreToEnumId(value);
        if (mapped != null) return mapped;
        const byLabel = Object.entries(CATEGORIA_MAP).find(([, label]) => label === value);
        if (byLabel) return parseInt(byLabel[0], 10);
    }
    const n = parseInt(value, 10);
    return Number.isFinite(n) && n > 0 && CATEGORIA_MAP[n] ? n : null;
};

/**
 * Resuelve la categoría visible del atleta con la misma prioridad que la grilla:
 * 1) `categoriaNombre` (catálogo SportTrack), 2) `categoria` (enum SIGDEF).
 */
export const resolveAtletaCategoria = (atleta) => {
    const rawNombre = (atleta?.categoriaNombre ?? atleta?.CategoriaNombre ?? '').trim();
    const rawEnum = normalizeCategoriaId(atleta?.categoria ?? atleta?.Categoria);

    if (rawNombre) {
        const mappedFromNombre = mapCategoriaNombreToEnumId(rawNombre);
        return {
            enumId: mappedFromNombre ?? rawEnum,
            displayLabel: rawNombre,
            isCatalogOnly: mappedFromNombre == null,
        };
    }

    if (rawEnum != null) {
        return {
            enumId: rawEnum,
            displayLabel: getCategoriaLabel(rawEnum),
            isCatalogOnly: false,
        };
    }

    return {
        enumId: null,
        displayLabel: null,
        isCatalogOnly: false,
    };
};
export const getCategoriaEdadLabel = (value) => CATEGORIA_EDAD_MAP[value] ?? 'Desconocido';
export const getDistanciaLabel = (value) => DISTANCIA_REGATA_MAP[value] ?? 'Desconocido';
export const getDistanciaShortLabel = (value) => DISTANCIA_REGATA_SHORT_MAP[value] ?? 'Desconocido';
export const getDistanciaMetros = (value) => DISTANCIA_REGATA_METROS[value] ?? 0;
export const getSexoLabel = (value) => SEXO_MAP[value] ?? 'Desconocido';

export const getEstadoPagoLabel = (value) => ESTADO_PAGO_MAP[value] ?? 'Desconocido';
export const getParentescoLabel = (value) => PARENTESCO_MAP[value] ?? 'Desconocido';
export const getRolTipoLabel = (value) => ROL_TIPO_MAP[value] ?? 'Desconocido';

export const getEstadoPagoColor = (value) => {
    switch (value) {
        case 1: return 'success';
        case 2: return 'danger';
        case 3: return 'warning';
        case 0: return 'secondary';
        default: return 'secondary';
    }
};

export const TIPO_DOCUMENTO_MAP = {
    0: 'DNI (Frente)',
    1: 'DNI (Dorso)',
    2: 'Pasaporte',
    3: 'Apto Médico',
    4: 'Foto Perfil',
    5: 'Autorización Menor',
    99: 'Otro'
};

export const ESTADO_FICHAJE_MAP = {
    0: 'Pendiente revisión',
    1: 'Observado',
    2: 'Aprobado',
    3: 'Rechazado',
    4: 'Baja',
};

export const ESTADO_APTO_MAP = {
    Vigente: 'Vigente',
    PorVencer: 'Por vencer',
    Vencido: 'Vencido',
    Faltante: 'Faltante',
    SinVencimientoInformado: 'Sin vencimiento',
};

export const getTipoDocumentoLabel = (value) => TIPO_DOCUMENTO_MAP[value] ?? 'Documento';
export const getTipoBoteLabel = (value) => TIPO_BOTE_MAP[value] ?? '-';
export const getEstadoFichajeLabel = (value) => ESTADO_FICHAJE_MAP[value] ?? ESTADO_FICHAJE_MAP[Number(value)] ?? 'Desconocido';
export const getEstadoAptoLabel = (value) => ESTADO_APTO_MAP[value] ?? value ?? 'Desconocido';

export const getEstadoFichajeColor = (value) => {
    switch (Number(value)) {
        case 0: return 'warning';
        case 1: return 'warning';
        case 2: return 'success';
        case 3: return 'danger';
        case 4: return 'secondary';
        default: return 'secondary';
    }
};

export const getEstadoAptoColor = (value) => {
    switch (value) {
        case 'Vigente': return 'success';
        case 'PorVencer': return 'warning';
        case 'Vencido': return 'danger';
        case 'Faltante': return 'danger';
        case 'SinVencimientoInformado': return 'secondary';
        default: return 'secondary';
    }
};
