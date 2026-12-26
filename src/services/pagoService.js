import { api } from './api';

const scopeQuery = (endpoint, fedId) =>
    fedId != null && fedId !== ''
        ? `${endpoint}${endpoint.includes('?') ? '&' : '?'}idFederacion=${encodeURIComponent(String(fedId))}`
        : endpoint;

const PagoService = {
    getHistorial: async (fedId) => {
        return api.get(scopeQuery('/pagos/historial', fedId));
    },

    registrarPago: async (pagoData) => {
        return api.post('/pagos/registrar', pagoData);
    },

    toggleClubStatus: async (clubId, alDia) => {
        return api.put(`/pagos/clubes/${clubId}/toggle`, alDia);
    },

    toggleAtletaStatus: async (atletaId, alDia) => {
        return api.put(`/pagos/atletas/${atletaId}/toggle`, alDia);
    },

    toggleInscripcionStatus: async (inscripcionId, pagado) => {
        return api.put(`/pagos/inscripciones/${inscripcionId}/toggle`, pagado);
    },

    eliminarPago: async (pagoId) => {
        return api.delete(`/pagos/${pagoId}`);
    },

    eliminarPagos: async (ids) => {
        return api.delete('/pagos/bulk', {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(ids),
        });
    },

    // Avisos de pago (Club -> Federación)
    getAvisos: async (fedId) => {
        return api.get(scopeQuery('/pagos/avisos', fedId));
    },

    crearAviso: async (avisoData, comprobanteFile = null) => {
        if (comprobanteFile) {
            const formData = new FormData();
            formData.append('incluyeAfiliacionClub', String(Boolean(avisoData.incluyeAfiliacionClub)));
            formData.append('atletasIdsJson', JSON.stringify(avisoData.atletasIds || []));
            formData.append('montoInformado', String(avisoData.montoInformado ?? 0));
            formData.append('medioPago', avisoData.medioPago || '');
            formData.append('referencia', avisoData.referencia || '');
            if (avisoData.notas) {
                formData.append('notas', avisoData.notas);
            }
            formData.append('comprobante', comprobanteFile);
            return api.upload('/pagos/avisos', formData);
        }
        return api.post('/pagos/avisos', avisoData);
    },

    aprobarAviso: async (avisoId, fedId) => {
        return api.post(scopeQuery(`/pagos/avisos/${avisoId}/aprobar`, fedId), {});
    },

    rechazarAviso: async (avisoId, motivo, fedId) => {
        return api.post(scopeQuery(`/pagos/avisos/${avisoId}/rechazar`, fedId), { motivo });
    },
};

export default PagoService;
