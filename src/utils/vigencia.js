const TZ = 'America/Argentina/Buenos_Aires';

export const parseUtc = (raw) => {
    if (!raw) return null;
    const str = String(raw).trim();
    const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(str);
    const d = new Date(str.includes('T') && !hasZone ? `${str}Z` : str);
    return Number.isNaN(d.getTime()) ? null : d;
};

export const fechaLocalISO = (date = new Date()) => {
    if (!date) return '';
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type)?.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
};

export const formatDia = (raw) => {
    if (!raw) return '—';
    const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
};

export const formatCarga = (raw) => {
    const d = parseUtc(raw);
    return d ? formatDia(fechaLocalISO(d)) : '—';
};

export const sumarPeriodo = (iso, cantidad, unidad) => {
    const [y, m, d] = iso.split('-').map(Number);
    let date;
    if (unidad === 'dias') {
        date = new Date(Date.UTC(y, m - 1, d + cantidad));
    } else {
        const meses = unidad === 'anios' ? cantidad * 12 : cantidad;
        const total = (y * 12) + (m - 1) + meses;
        const ny = Math.floor(total / 12);
        const nm = total % 12;
        const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
        date = new Date(Date.UTC(ny, nm, Math.min(d, last)));
    }
    return date.toISOString().slice(0, 10);
};

export const finAptoISO = (fechaCarga) => {
    const d = parseUtc(fechaCarga);
    return d ? sumarPeriodo(fechaLocalISO(d), 1, 'anios') : '';
};

export const normalizarDocumentos = (response) => {
    let list = [];
    if (Array.isArray(response)) list = response;
    else if (Array.isArray(response?.data?.documentos)) list = response.data.documentos;
    else if (Array.isArray(response?.documentos)) list = response.documentos;
    else if (Array.isArray(response?.data)) list = response.data;

    return list.map((doc) => ({
        ...doc,
        id: doc.id ?? doc.Id,
        tipoDocumento: doc.tipoDocumento ?? doc.TipoDocumento,
        urlArchivo: doc.urlArchivo || doc.UrlArchivo || doc.url || doc.Url || '',
        fechaCarga: doc.fechaCarga ?? doc.FechaCarga,
    }));
};

export const ultimoApto = (docs) =>
    (Array.isArray(docs) ? docs : [])
        .filter((d) => Number(d.tipoDocumento ?? d.TipoDocumento) === 3 || (d.tipoDocumento ?? d.TipoDocumento) === 'AptoMedico')
        .sort((a, b) => {
            const ta = parseUtc(a.fechaCarga ?? a.FechaCarga)?.getTime() ?? 0;
            const tb = parseUtc(b.fechaCarga ?? b.FechaCarga)?.getTime() ?? 0;
            return tb - ta || Number(b.id ?? b.Id ?? 0) - Number(a.id ?? a.Id ?? 0);
        })[0] || null;

export const estadoAptoDesdeDocumento = (doc) => {
    if (!doc) return null;
    const fin = finAptoISO(doc.fechaCarga ?? doc.FechaCarga);
    if (!fin) return null;
    const hoy = fechaLocalISO();
    if (fin < hoy) return 'Vencido';
    if (fin <= sumarPeriodo(hoy, 30, 'dias')) return 'PorVencer';
    return 'Vigente';
};
