import { api } from './api';

const CobrosEventoService = {
    get: async (fedId) => {
        const query = fedId ? `?idFederacion=${encodeURIComponent(String(fedId))}` : '';
        const data = await api.get(`/pagos/eventos${query}`);
        return {
            eventos: data?.eventos || [],
            cobros: (data?.cobros || []).map((c) => ({ ...c, idClub: c.idClub ?? c.clubId ?? null })),
        };
    },
    cobrar: (payload) => api.post('/pagos/eventos/cobrar', payload),
    cambiarEstado: (ids, pagado) => api.put('/pagos/eventos/estado', { ids, pagado }),
    configurar: (eventoId, payload) => api.put(`/pagos/eventos/${eventoId}/configuracion`, payload),
};

export default CobrosEventoService;
