import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
    Search,
    CheckCircle2,
    AlertCircle,
    Plus,
    RefreshCw,
    Building2,
    Users,
    Receipt,
    Trash2,
    FileDown,
    Printer,
    Share2,
    BellRing,
    Check,
    XCircle,
    Clock,
    Eye,
    FileText,
    Image as ImageIcon,
    ExternalLink,
    ChevronUp,
    ChevronDown,
    ChevronsUpDown,
    Calendar,
} from 'lucide-react';
import { useSort } from '../../../hooks/useSort';
import { getPersonNombre, getPersonApellido, PERSON_NAME_SORT_ACCESSORS } from '../../../utils/personName';
import { api } from '../../../services/api';
import PagoService from '../../../services/pagoService';
import { notifyUnreadMessagesChanged } from '../../../hooks/useUnreadMessages';
import Modal from '../../../components/common/Modal';
import { withFederationScope, getClubFederationId, pick, getClubId } from '../../../utils/apiHelpers';
import { getEstadoPagoLabel, getEstadoPagoColor } from '../../../utils/enums';
import { matchesSearch } from '../../../utils/searchUtils';
import { downloadReciboPdf, printRecibo, shareRecibo } from '../../../utils/reciboExport';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import { useAuth } from '../../../context/AuthContext';
import { useDevice } from '../../../hooks/useDevice';
import PageHeader from '../../../components/common/PageHeader';
import RegistrarPagoModal from './RegistrarPagoModal';
import { formatDia } from '../../../utils/vigencia';
import CobrosEventoService from '../../../services/cobrosEventoService';
import PagosEventos, { DeudasEventosAtleta } from '../../../components/common/PagosEventos';
import { agruparCobrosPorAtleta, esDeudaEvento, formatMontoEvento } from '../../../components/common/pagosEventosUtils';
import './PagosClubes.css';

const ESTADO_PAGO_PAGADO = 1;

const isPdfAttachment = (url, contentType, nombre) => {
    if (contentType && contentType.toLowerCase().includes('pdf')) return true;
    if (nombre && nombre.toLowerCase().endsWith('.pdf')) return true;
    if (url && (url.toLowerCase().includes('.pdf') || url.startsWith('data:application/pdf'))) return true;
    return false;
};

const normalizeClub = (c) => ({
    idClub: getClubId(c, { allowBareId: true }),
    nombre: pick(c, 'nombre', 'Nombre') || 'Sin nombre',
    siglas: pick(c, 'sigla', 'Sigla', 'siglas', 'Siglas') || '',
    idFederacion: getClubFederationId(c),
    federacionNombre: pick(c, 'federacionNombre', 'FederacionNombre') || '',
    pagoAfiliacionAlDia: pick(c, 'pagoAfiliacionAlDia', 'PagoAfiliacionAlDia') !== false,
    fechaVencimientoAfiliacion: pick(c, 'fechaVencimientoAfiliacion', 'FechaVencimientoAfiliacion') || null,
    solicitudPagoPendiente: !!pick(c, 'solicitudPagoPendiente', 'SolicitudPagoPendiente'),
});

const resolveNombrePersona = (a) => {
    const flat = pick(a, 'nombrePersona', 'NombrePersona');
    if (flat && String(flat).trim()) return String(flat).trim();

    const persona =
        a?.participante ?? a?.Participante ?? a?.persona ?? a?.Persona ?? null;
    const nombre = pick(persona, 'nombre', 'Nombre') || '';
    const apellido = pick(persona, 'apellido', 'Apellido') || '';
    const full = `${nombre} ${apellido}`.trim();
    return full || 'Sin nombre';
};

const resolveDocumento = (a) => {
    const flat = pick(a, 'documento', 'Documento', 'dni', 'Dni');
    if (flat && String(flat).trim() && String(flat).trim() !== '-') {
        return String(flat).trim();
    }
    const persona =
        a?.participante ?? a?.Participante ?? a?.persona ?? a?.Persona ?? null;
    return pick(persona, 'documento', 'Documento', 'dni', 'Dni') || '-';
};

const resolveNombreClub = (a) => {
    const flat = pick(a, 'nombreClub', 'NombreClub');
    if (flat && String(flat).trim()) return String(flat).trim();

    const club = a?.club ?? a?.Club ?? null;
    const clubNombre = pick(club, 'nombre', 'Nombre');
    if (clubNombre && String(clubNombre).trim()) return String(clubNombre).trim();

    return 'Agente Libre';
};

const normalizeAtleta = (a) => {
    const estadoPago = Number(pick(a, 'estadoPago', 'EstadoPago') ?? 0);
    return {
        participanteId: pick(a, 'participanteId', 'ParticipanteId', 'idPersona', 'IdPersona'),
        nombrePersona: resolveNombrePersona(a),
        documento: resolveDocumento(a),
        nombreClub: resolveNombreClub(a),
        idClub: getClubId(a) || getClubId(a?.participante ?? a?.Participante ?? null),
        categoriaNombre: pick(a, 'categoriaNombre', 'CategoriaNombre') || '',
        estadoPago,
        alDia: estadoPago === ESTADO_PAGO_PAGADO,
        fechaVencimientoAfiliacion: pick(a, 'fechaVencimientoAfiliacion', 'FechaVencimientoAfiliacion') || null,
    };
};

const extractAtletasPayload = (response) => {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.data)) return response.data;
    if (Array.isArray(response?.Data)) return response.Data;
    if (Array.isArray(response?.items)) return response.items;
    return [];
};

const normalizeRecibo = (p) => ({
    id: pick(p, 'id', 'Id'),
    tipoPago: pick(p, 'tipoPago', 'TipoPago') || '',
    clubId: getClubId(p),
    clubNombre: pick(p, 'clubNombre', 'ClubNombre') || '',
    participanteClubId: pick(p, 'participanteClubId', 'ParticipanteClubId') || null,
    participanteClubNombre: pick(p, 'participanteClubNombre', 'ParticipanteClubNombre') || '',
    participanteId: pick(p, 'participanteId', 'ParticipanteId'),
    participanteNombre: pick(p, 'participanteNombre', 'ParticipanteNombre') || 'Sin nombre',
    eventoNombre: pick(p, 'eventoNombre', 'EventoNombre') || '',
    monto: Number(pick(p, 'monto', 'Monto') ?? 0),
    fechaPago: pick(p, 'fechaPago', 'FechaPago'),
    referencia: pick(p, 'referencia', 'Referencia') || '-',
    registradoPor: pick(p, 'registradoPor', 'RegistradoPor') || '-',
    notas: pick(p, 'notas', 'Notas') || '',
});

const formatMonto = (value) =>
    new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(Number(value) || 0);

const formatFecha = (value) => {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const tipoPagoLabel = (tipo) => {
    switch (tipo) {
        case 'AtletaAfiliacion':
            return 'Cuota atleta';
        case 'ClubAfiliacion':
            return 'Afiliación club';
        case 'InscripcionEvento':
            return 'Inscripción evento';
        default:
            return tipo || 'Pago';
    }
};

/** Concepto de deuda visible en la columna "Debe". */
const getDebeLabel = (estadoPago) => {
    switch (Number(estadoPago)) {
        case 1:
            return { text: 'Al día', tone: 'ok' };
        case 2:
            return { text: 'Cuota de afiliación (vencida)', tone: 'debt' };
        case 3:
            return { text: 'Saldo parcial de afiliación', tone: 'partial' };
        default:
            return { text: 'Cuota de afiliación', tone: 'debt' };
    }
};

const PagosClubes = () => {
    const { user } = useAuth();
    const { isNative, isMobile } = useDevice();
    const isMobileView = isMobile || isNative;
    const { fedId } = useParams();
    const isSuperAdminView = Boolean(fedId);
    const backTo = isSuperAdminView ? `/superadmin/federacion/${fedId}` : '/dashboard';
    const [activeTab, setActiveTab] = useState('clubes');
    const [clubes, setClubes] = useState([]);
    const [atletas, setAtletas] = useState([]);
    const [recibos, setRecibos] = useState([]);
    const [avisos, setAvisos] = useState([]);
    const [cobrosEvento, setCobrosEvento] = useState({ cobros: [], eventos: [] });
    const [errorCobrosEvento, setErrorCobrosEvento] = useState('');
    const [eventoCobroInicial, setEventoCobroInicial] = useState(null);
    const [avisoFilter, setAvisoFilter] = useState('pendientes');
    const [reviewingAviso, setReviewingAviso] = useState(null);
    const [rejectAvisoModal, setRejectAvisoModal] = useState(null);
    const [rejectMotivo, setRejectMotivo] = useState('');
    const [viewerComprobante, setViewerComprobante] = useState(null);
    const [confirmApproveAviso, setConfirmApproveAviso] = useState(null);
    const [federacion, setFederacion] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [togglingId, setTogglingId] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [clubFilter, setClubFilter] = useState('');
    const [atletaFilter, setAtletaFilter] = useState('deudores');
    const [reciboTipoFilter, setReciboTipoFilter] = useState('todos');
    const [reciboAtletaId, setReciboAtletaId] = useState(null);
    const [selectedReciboIds, setSelectedReciboIds] = useState([]);
    const [deletingRecibos, setDeletingRecibos] = useState(false);
    const [exportingReciboId, setExportingReciboId] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState({
        isOpen: false,
        ids: [],
        message: '',
    });
    const [alert, setAlert] = useState(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [modalClub, setModalClub] = useState(null);
    const [modalAtleta, setModalAtleta] = useState(null);

    const showAlert = (type, message) => {
        setAlert({ type, message });
        setTimeout(() => setAlert(null), 3500);
    };

    const loadClubes = useCallback(async () => {
        const data = await api.get(withFederationScope('/Clubes', fedId));
        let list = Array.isArray(data) ? data.map(normalizeClub) : [];

        if (fedId) {
            list = list.filter((c) => String(c.idFederacion ?? '') === String(fedId));
        }

        setClubes(list);
    }, [fedId]);

    const loadAtletas = useCallback(async () => {
        let raw = [];

        // Preferir paged: trae nombrePersona/nombreClub planos.
        try {
            const paged = await api.get(
                withFederationScope('/Atleta/paged?pageNumber=1&pageSize=5000', fedId)
            );
            raw = extractAtletasPayload(paged);
        } catch (pagedErr) {
            console.warn('Pagos: /Atleta/paged no disponible, usando /Atleta:', pagedErr?.message);
        }

        if (raw.length === 0) {
            const data = await api.get(withFederationScope('/Atleta', fedId));
            raw = extractAtletasPayload(data);
        }

        const list = raw.map(normalizeAtleta);
        setAtletas(list.filter((a) => a.participanteId != null));
    }, [fedId]);

    const loadHistorial = useCallback(async () => {
        const data = await PagoService.getHistorial(fedId);
        const list = Array.isArray(data) ? data.map(normalizeRecibo) : [];
        setRecibos(list);
    }, [fedId]);

    const loadAvisos = useCallback(async () => {
        try {
            const data = await PagoService.getAvisos(fedId);
            setAvisos(Array.isArray(data) ? data : []);
        } catch (err) {
            console.warn('No se pudieron cargar avisos de pago:', err?.message);
            setAvisos([]);
        }
    }, [fedId]);

    const loadCobrosEvento = useCallback(async () => {
        try {
            const data = await CobrosEventoService.get(fedId);
            setCobrosEvento(data);
            setErrorCobrosEvento('');
        } catch (err) {
            console.error('Error cargando pagos de eventos:', err);
            setErrorCobrosEvento('No se pudieron cargar los pagos de eventos.');
        }
    }, [fedId]);

    const loadFederacion = useCallback(async () => {
        const targetFedId = fedId || user?.idFederacion || null;
        try {
            if (targetFedId) {
                const data = await api.get(`/Federaciones/${targetFedId}`);
                if (data) {
                    setFederacion(data);
                    return;
                }
            }
            const list = await api.get('/Federaciones');
            if (Array.isArray(list) && list.length > 0) {
                setFederacion(list[0]);
            }
        } catch (err) {
            console.warn('No se pudo cargar datos de federación para recibos:', err?.message);
            setFederacion(null);
        }
    }, [fedId, user?.idFederacion]);

    const loadAll = useCallback(async () => {
        await Promise.all([loadClubes(), loadAtletas(), loadHistorial(), loadAvisos(), loadFederacion(), loadCobrosEvento()]);
    }, [loadClubes, loadAtletas, loadHistorial, loadAvisos, loadFederacion, loadCobrosEvento]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                await loadAll();
            } catch (err) {
                console.error('Error cargando pagos:', err);
                if (!cancelled) showAlert('error', 'Error al cargar el estado de pagos.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [loadAll]);

    useEffect(() => {
        if (activeTab !== 'recibos') {
            setReciboAtletaId(null);
            setSelectedReciboIds([]);
        }
    }, [activeTab]);

    useEffect(() => {
        setSelectedReciboIds([]);
    }, [reciboTipoFilter, reciboAtletaId, searchTerm, clubFilter]);

    useEffect(() => {
        setClubFilter('');
    }, [fedId]);

    const openRecibosAtleta = (atleta) => {
        setReciboAtletaId(atleta.participanteId);
        setSearchTerm('');
        setSelectedReciboIds([]);
        setActiveTab('recibos');
    };

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await loadAll();
            showAlert('success', 'Datos actualizados.');
        } catch {
            showAlert('error', 'Error al refrescar.');
        } finally {
            setRefreshing(false);
        }
    };

    const handleToggleClub = async (club) => {
        const nextStatus = !club.pagoAfiliacionAlDia;
        setTogglingId(`club-${club.idClub}`);
        setClubes((prev) =>
            prev.map((c) =>
                c.idClub === club.idClub ? { ...c, pagoAfiliacionAlDia: nextStatus } : c
            )
        );
        try {
            await PagoService.toggleClubStatus(club.idClub, nextStatus);
            loadClubes().catch(() => {});
            showAlert('success', `Estado de ${club.nombre} actualizado.`);
        } catch (err) {
            setClubes((prev) =>
                prev.map((c) =>
                    c.idClub === club.idClub ? { ...c, pagoAfiliacionAlDia: club.pagoAfiliacionAlDia } : c
                )
            );
            showAlert('error', err.message || 'Error al cambiar el estado del club.');
        } finally {
            setTogglingId(null);
        }
    };

    const handleToggleAtleta = async (atleta) => {
        const nextAlDia = !atleta.alDia;
        const nextEstado = nextAlDia ? ESTADO_PAGO_PAGADO : 0;
        setTogglingId(`atleta-${atleta.participanteId}`);
        setAtletas((prev) =>
            prev.map((a) =>
                a.participanteId === atleta.participanteId
                    ? { ...a, alDia: nextAlDia, estadoPago: nextEstado }
                    : a
            )
        );
        try {
            await PagoService.toggleAtletaStatus(atleta.participanteId, nextAlDia);
            loadAtletas().catch(() => {});
            showAlert(
                'success',
                nextAlDia
                    ? `${atleta.nombrePersona} marcado al día.`
                    : `${atleta.nombrePersona} marcado como deudor (cuota de afiliación).`
            );
        } catch (err) {
            setAtletas((prev) =>
                prev.map((a) =>
                    a.participanteId === atleta.participanteId
                        ? { ...a, alDia: atleta.alDia, estadoPago: atleta.estadoPago }
                        : a
                )
            );
            showAlert('error', err.message || 'Error al cambiar el estado del atleta.');
        } finally {
            setTogglingId(null);
        }
    };

    const handleOpenRegistrarClub = (club) => {
        setModalAtleta(null);
        setModalClub(club);
        setModalOpen(true);
    };

    const handleOpenRegistrarAtleta = (atleta) => {
        setModalClub(null);
        setModalAtleta(atleta);
        setModalOpen(true);
    };

    const handleRegistrarPago = async ({ monto, referencia, notas }) => {
        if (modalAtleta) {
            await PagoService.registrarPago({
                tipoPago: 'AtletaAfiliacion',
                clubId: null,
                participanteId: modalAtleta.participanteId,
                inscripcionId: null,
                monto,
                referencia,
                notas,
            });
            showAlert('success', `Recibo registrado para ${modalAtleta.nombrePersona}.`);
            await Promise.all([loadAtletas(), loadHistorial()]);
            return;
        }

        await PagoService.registrarPago({
            tipoPago: 'ClubAfiliacion',
            clubId: modalClub.idClub,
            participanteId: null,
            inscripcionId: null,
            monto,
            referencia,
            notas,
        });
        showAlert('success', `Recibo registrado para ${modalClub.nombre}.`);
        await Promise.all([loadClubes(), loadHistorial()]);
    };

    const atletasPorId = new Map(atletas.map((a) => [String(a.participanteId), a]));

    const getReciboClub = (recibo) => {
        if (recibo.clubId) return { id: recibo.clubId, nombre: recibo.clubNombre };
        if (recibo.participanteClubId) {
            return { id: recibo.participanteClubId, nombre: recibo.participanteClubNombre };
        }
        const atleta = recibo.participanteId != null
            ? atletasPorId.get(String(recibo.participanteId))
            : null;
        return atleta?.idClub ? { id: atleta.idClub, nombre: atleta.nombreClub } : { id: null, nombre: '' };
    };

    const clubFilterOptions = (() => {
        const options = new Map();
        const add = (id, nombre) => {
            if (id && !options.has(String(id))) {
                options.set(String(id), { id: String(id), nombre: nombre || `Club ${id}` });
            }
        };
        clubes.forEach((c) => add(c.idClub, c.nombre));
        atletas.forEach((a) => add(a.idClub, a.nombreClub));
        recibos.forEach((r) => {
            const c = getReciboClub(r);
            add(c.id, c.nombre);
        });
        avisos.forEach((a) => add(getClubId(a), pick(a, 'clubNombre', 'ClubNombre')));
        cobrosEvento.cobros.forEach((c) => add(c.idClub, c.clubNombre));
        return Array.from(options.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    })();

    const matchesClub = (id) => {
        if (!clubFilter) return true;
        if (clubFilter === 'sin-club') return !id;
        return id != null && String(id) === clubFilter;
    };

    const clubesDelFiltro = clubes.filter((club) => matchesClub(club.idClub));
    const atletasDelFiltro = atletas.filter((atleta) => matchesClub(atleta.idClub));

    const filteredClubes = clubesDelFiltro.filter((club) =>
        matchesSearch(searchTerm, club.nombre, club.siglas)
    );

    const cobrosPorAtleta = agruparCobrosPorAtleta(cobrosEvento.cobros);
    const getCobrosAtleta = (atleta) => cobrosPorAtleta.get(String(atleta.participanteId)) || [];
    const atletaTieneDeuda = (atleta) => !atleta.alDia || getCobrosAtleta(atleta).some(esDeudaEvento);

    const filteredAtletas = atletasDelFiltro.filter((atleta) => {
        const matchesText = matchesSearch(
            searchTerm,
            atleta.nombrePersona,
            atleta.documento,
            atleta.nombreClub
        );
        if (!matchesText) return false;
        if (atletaFilter === 'deudores') return atletaTieneDeuda(atleta);
        if (atletaFilter === 'alDia') return !atletaTieneDeuda(atleta);
        return true;
    });

    const { items: sortedFilteredAtletas, requestSort: requestAtletaSort, sortConfig: atletaSortConfig } = useSort(
        filteredAtletas,
        { key: null, direction: 'asc' },
        PERSON_NAME_SORT_ACCESSORS
    );

    const recibosAtletas = recibos.filter((r) => r.tipoPago === 'AtletaAfiliacion');

    const filteredRecibos = recibos.filter((recibo) => {
        if (!matchesClub(getReciboClub(recibo).id)) return false;
        if (reciboAtletaId != null && Number(recibo.participanteId) !== Number(reciboAtletaId)) {
            return false;
        }
        if (reciboTipoFilter === 'atletas' && recibo.tipoPago !== 'AtletaAfiliacion') {
            return false;
        }
        if (reciboTipoFilter === 'eventos' && recibo.tipoPago !== 'InscripcionEvento') {
            return false;
        }
        if (reciboTipoFilter === 'clubes' && recibo.tipoPago !== 'ClubAfiliacion') {
            return false;
        }
        const beneficiario =
            recibo.tipoPago === 'ClubAfiliacion'
                ? recibo.clubNombre
                : recibo.participanteNombre;
        return matchesSearch(
            searchTerm,
            beneficiario,
            recibo.clubNombre,
            recibo.participanteNombre,
            recibo.referencia,
            recibo.notas,
            recibo.registradoPor,
            recibo.eventoNombre,
            tipoPagoLabel(recibo.tipoPago)
        );
    });

    const totalRecibosFiltrados = filteredRecibos.reduce(
        (sum, recibo) => sum + (Number(recibo.monto) || 0),
        0
    );
    const totalRecibosGeneral = recibos.reduce(
        (sum, recibo) => sum + (Number(recibo.monto) || 0),
        0
    );
    const recibosDelFiltro = recibos.filter((r) => matchesClub(getReciboClub(r).id));
    const totalClubes = recibosDelFiltro
        .filter((r) => r.tipoPago === 'ClubAfiliacion')
        .reduce((sum, r) => sum + (Number(r.monto) || 0), 0);
    const totalAtletas = recibosDelFiltro
        .filter((r) => r.tipoPago === 'AtletaAfiliacion')
        .reduce((sum, r) => sum + (Number(r.monto) || 0), 0);

    const allVisibleSelected =
        filteredRecibos.length > 0 &&
        filteredRecibos.every((r) => selectedReciboIds.includes(r.id));

    const toggleSelectRecibo = (id) => {
        setSelectedReciboIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const toggleSelectAllRecibos = () => {
        if (allVisibleSelected) {
            setSelectedReciboIds([]);
            return;
        }
        setSelectedReciboIds(filteredRecibos.map((r) => r.id));
    };

    const askDeleteRecibos = (ids) => {
        const uniqueIds = [...new Set((ids || []).filter((id) => id != null))];
        if (uniqueIds.length === 0) return;
        setConfirmDelete({
            isOpen: true,
            ids: uniqueIds,
            message:
                (uniqueIds.length === 1
                    ? '¿Eliminar este recibo? Esta acción no se puede deshacer.'
                    : `¿Eliminar ${uniqueIds.length} recibos seleccionados? Esta acción no se puede deshacer.`) +
                (recibos.some((r) => uniqueIds.includes(r.id) && r.tipoPago === 'InscripcionEvento')
                    ? ' Los cobros de eventos asociados volverán a quedar pendientes.'
                    : ''),
        });
    };

    const handleConfirmDeleteRecibos = async () => {
        const ids = confirmDelete.ids;
        setDeletingRecibos(true);
        try {
            if (ids.length === 1) {
                await PagoService.eliminarPago(ids[0]);
            } else {
                await PagoService.eliminarPagos(ids);
            }
            setSelectedReciboIds((prev) => prev.filter((id) => !ids.includes(id)));
            setConfirmDelete({ isOpen: false, ids: [], message: '' });
            await Promise.all([loadHistorial(), loadCobrosEvento()]);
            showAlert(
                'success',
                ids.length === 1 ? 'Recibo eliminado.' : `${ids.length} recibos eliminados.`
            );
        } catch (err) {
            showAlert('error', err.message || 'No se pudieron eliminar los recibos.');
        } finally {
            setDeletingRecibos(false);
        }
    };

    const alDiaCount = clubesDelFiltro.filter((c) => c.pagoAfiliacionAlDia).length;
    const deudorCount = clubesDelFiltro.length - alDiaCount;
    const atletasAlDiaCount = atletasDelFiltro.filter((a) => !atletaTieneDeuda(a)).length;
    const atletasDeudorCount = atletasDelFiltro.length - atletasAlDiaCount;
    const avisosDelFiltro = avisos.filter((a) => matchesClub(getClubId(a)));
    const avisosPendientesCount = avisosDelFiltro.filter((a) => Number(a.estado ?? a.Estado) === 0).length;

    const isClubesTab = activeTab === 'clubes';
    const isAtletasTab = activeTab === 'atletas';
    const isRecibosTab = activeTab === 'recibos';
    const isAvisosTab = activeTab === 'avisos';
    const isEventosTab = activeTab === 'eventos';
    const eventosPendientesCount = cobrosEvento.cobros.filter((c) => matchesClub(c.idClub) && esDeudaEvento(c)).length;

    const filteredAvisos = avisosDelFiltro.filter((aviso) => {
        const est = Number(aviso.estado ?? aviso.Estado ?? 0);
        if (avisoFilter === 'pendientes' && est !== 0) return false;
        if (avisoFilter === 'aprobados' && est !== 1) return false;
        if (avisoFilter === 'rechazados' && est !== 2) return false;
        if (!searchTerm.trim()) return true;
        const atletasTexto = (aviso.atletas || [])
            .map((a) => `${a.nombreCompleto || ''} ${a.documento || ''}`)
            .join(' ');
        return matchesSearch(
            searchTerm,
            aviso.clubNombre,
            aviso.referencia,
            aviso.medioPago,
            aviso.notas,
            aviso.enviadoPor,
            atletasTexto
        );
    });

    const handleConfirmApproveAviso = async () => {
        if (!confirmApproveAviso) return;
        const aviso = confirmApproveAviso;
        setReviewingAviso(aviso.id);
        try {
            await PagoService.aprobarAviso(aviso.id, fedId);
            setConfirmApproveAviso(null);
            await loadAll();
            notifyUnreadMessagesChanged();
            showAlert(
                'success',
                `Aviso #${aviso.id} aprobado: se actualizaron los estados de pago y se generaron los recibos.`
            );
        } catch (err) {
            showAlert('error', err.message || 'No se pudo aprobar el aviso de pago.');
        } finally {
            setReviewingAviso(null);
        }
    };

    const handleConfirmRejectAviso = async () => {
        if (!rejectAvisoModal) return;
        if (!rejectMotivo.trim()) {
            showAlert('error', 'Indicá el motivo del rechazo.');
            return;
        }
        const aviso = rejectAvisoModal;
        setReviewingAviso(aviso.id);
        try {
            await PagoService.rechazarAviso(aviso.id, rejectMotivo.trim(), fedId);
            setRejectAvisoModal(null);
            setRejectMotivo('');
            await loadAll();
            notifyUnreadMessagesChanged();
            showAlert('success', `Aviso #${aviso.id} rechazado y notificado al club.`);
        } catch (err) {
            showAlert('error', err.message || 'No se pudo rechazar el aviso de pago.');
        } finally {
            setReviewingAviso(null);
        }
    };

    const reciboAtletaNombre =
        reciboAtletaId == null
            ? null
            : atletas.find((a) => Number(a.participanteId) === Number(reciboAtletaId))?.nombrePersona ||
              recibosAtletas.find((r) => Number(r.participanteId) === Number(reciboAtletaId))
                  ?.participanteNombre ||
              'Atleta';

    const getReciboBeneficiario = (recibo) => {
        if (recibo.tipoPago === 'ClubAfiliacion') {
            return recibo.clubNombre || 'Club';
        }
        if (recibo.tipoPago === 'InscripcionEvento') {
            return recibo.participanteNombre || recibo.eventoNombre || 'Inscripción';
        }
        return recibo.participanteNombre || 'Atleta';
    };

    const getReciboHelpers = (recibo) => ({
        formatMonto,
        formatFecha,
        tipoPagoLabel,
        beneficiario: getReciboBeneficiario(recibo),
    });

    const runReciboAction = async (recibo, action) => {
        setExportingReciboId(recibo.id);
        try {
            const helpers = getReciboHelpers(recibo);
            if (action === 'pdf') {
                downloadReciboPdf(recibo, federacion, helpers);
                showAlert('success', 'PDF del recibo descargado.');
            } else if (action === 'print') {
                printRecibo(recibo, federacion, helpers);
            } else if (action === 'share') {
                const result = await shareRecibo(recibo, federacion, helpers);
                if (result?.method === 'cancelled') return;
                if (result?.method === 'download-only') {
                    showAlert('success', 'PDF descargado. Podés compartirlo desde tu carpeta de descargas.');
                } else {
                    showAlert('success', 'Recibo listo para compartir.');
                }
            }
        } catch (err) {
            console.error('Error exportando recibo:', err);
            showAlert('error', err.message || 'No se pudo exportar el recibo.');
        } finally {
            setExportingReciboId(null);
        }
    };

    return (
        <div className={`page-container pagos-page ${isMobileView ? 'mobile-view' : ''}`}>
            {isSuperAdminView && (
                <div
                    style={{
                        background: 'linear-gradient(135deg, rgba(59,130,246,0.12) 0%, rgba(139,92,246,0.08) 100%)',
                        border: '1px solid rgba(59,130,246,0.3)',
                        borderRadius: '10px',
                        padding: '0.7rem 1.1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        marginBottom: '0.75rem',
                    }}
                >
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        Modo Supervisión SuperAdmin
                    </span>
                </div>
            )}

            <PageHeader
                title={
                    isClubesTab
                        ? 'Clubes Afiliados'
                        : isAtletasTab
                          ? 'Atletas Federados'
                          : isAvisosTab
                            ? 'Avisos de Pago de Clubes'
                            : isEventosTab
                              ? 'Pagos de Eventos'
                              : 'Recibos'
                }
                subtitle={
                    isClubesTab
                        ? 'Estado de pago de la suscripción anual a la federación (sincronizado con SportTrack).'
                        : isAtletasTab
                          ? 'Consultá las deudas de afiliación y de eventos, y registrá el cobro de cada atleta.'
                          : isEventosTab
                            ? 'Un cobro por atleta y evento, sincronizado con SportTrack.'
                          : isAvisosTab
                            ? 'Corroborá los pagos informados por los clubes y aprobá en un clic el estado de todos los atletas incluidos.'
                            : reciboAtletaNombre
                              ? `Historial de recibos de ${reciboAtletaNombre}.`
                              : 'Historial de todos los recibos registrados (clubes y atletas).'
                }
                icon={isClubesTab ? Building2 : isAtletasTab ? Users : isAvisosTab ? BellRing : isEventosTab ? Calendar : Receipt}
                backTo={backTo}
                backLabel={isSuperAdminView ? 'Dashboard federación' : 'Dashboard'}
                actions={(
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div className="pagos-stats">
                        {isClubesTab && (
                            <>
                                <span className="pagos-stat pagos-stat-ok">
                                    <CheckCircle2 size={14} /> {alDiaCount} al día
                                </span>
                                <span className="pagos-stat pagos-stat-debt">
                                    <AlertCircle size={14} /> {deudorCount} deudor{deudorCount === 1 ? '' : 'es'}
                                </span>
                            </>
                        )}
                        {isAtletasTab && (
                            <>
                                <span className="pagos-stat pagos-stat-ok">
                                    <CheckCircle2 size={14} /> {atletasAlDiaCount} al día
                                </span>
                                <span className="pagos-stat pagos-stat-debt">
                                    <AlertCircle size={14} /> {atletasDeudorCount} con deuda
                                </span>
                            </>
                        )}
                        {isAvisosTab && (
                            <span className={`pagos-stat ${avisosPendientesCount > 0 ? 'pagos-stat-debt' : 'pagos-stat-ok'}`}>
                                <Clock size={14} /> {avisosPendientesCount} pendiente
                                {avisosPendientesCount === 1 ? '' : 's'}
                            </span>
                        )}
                        {isRecibosTab && (
                            <span className="pagos-stat pagos-stat-ok">
                                <Receipt size={14} /> {filteredRecibos.length} recibo
                                {filteredRecibos.length === 1 ? '' : 's'}
                            </span>
                        )}
                    </div>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={RefreshCw}
                        onClick={handleRefresh}
                        isLoading={refreshing}
                        disabled={loading}
                    >
                        Actualizar
                    </Button>
                </div>
                )}
            />

            {isRecibosTab && !loading && (
                <div className="pagos-totales">
                    <div className="pagos-total-card pagos-total-card-main">
                        <span className="pagos-total-label">Total registrado</span>
                        <strong className="pagos-total-value">{formatMonto(totalRecibosGeneral)}</strong>
                        <span className="pagos-total-hint">
                            {recibos.length} recibo{recibos.length === 1 ? '' : 's'} en el sistema
                        </span>
                    </div>
                    <div className="pagos-total-card">
                        <span className="pagos-total-label">Vista actual</span>
                        <strong className="pagos-total-value">{formatMonto(totalRecibosFiltrados)}</strong>
                        <span className="pagos-total-hint">
                            Suma de los {filteredRecibos.length} recibo
                            {filteredRecibos.length === 1 ? '' : 's'} filtrados
                        </span>
                    </div>
                    <div className="pagos-total-card">
                        <span className="pagos-total-label">Clubes</span>
                        <strong className="pagos-total-value">{formatMonto(totalClubes)}</strong>
                    </div>
                    <div className="pagos-total-card">
                        <span className="pagos-total-label">Atletas</span>
                        <strong className="pagos-total-value">{formatMonto(totalAtletas)}</strong>
                    </div>
                </div>
            )}

            <div className="pagos-tabs" role="tablist">
                <button
                    type="button"
                    role="tab"
                    aria-selected={isClubesTab}
                    className={`pagos-tab ${isClubesTab ? 'pagos-tab-active' : ''}`}
                    onClick={() => setActiveTab('clubes')}
                >
                    <Building2 size={16} /> Clubes
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={isAtletasTab}
                    className={`pagos-tab ${isAtletasTab ? 'pagos-tab-active' : ''}`}
                    onClick={() => setActiveTab('atletas')}
                >
                    <Users size={16} /> Atletas
                    {atletasDeudorCount > 0 && (
                        <span className="pagos-tab-badge">{atletasDeudorCount}</span>
                    )}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={isEventosTab}
                    className={`pagos-tab ${isEventosTab ? 'pagos-tab-active' : ''}`}
                    onClick={() => {
                        setEventoCobroInicial(null);
                        setActiveTab('eventos');
                    }}
                >
                    <Calendar size={16} /> Eventos
                    {eventosPendientesCount > 0 && (
                        <span className="pagos-tab-badge">{eventosPendientesCount}</span>
                    )}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={isAvisosTab}
                    className={`pagos-tab ${isAvisosTab ? 'pagos-tab-active' : ''}`}
                    onClick={() => setActiveTab('avisos')}
                >
                    <BellRing size={16} /> Avisos de clubes
                    {avisosPendientesCount > 0 && (
                        <span className="pagos-tab-badge">{avisosPendientesCount}</span>
                    )}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={isRecibosTab}
                    className={`pagos-tab ${isRecibosTab ? 'pagos-tab-active' : ''}`}
                    onClick={() => setActiveTab('recibos')}
                >
                    <Receipt size={16} /> Recibos
                    {recibosDelFiltro.length > 0 && (
                        <span className="pagos-tab-badge pagos-tab-badge-muted">
                            {recibosDelFiltro.length}
                        </span>
                    )}
                </button>
            </div>

            {alert && (
                <div className={`pagos-alert pagos-alert-${alert.type}`}>
                    {alert.message}
                </div>
            )}

            <Card className="pagos-content-card">
                <div className="pagos-toolbar">
                    <div className="pagos-search">
                        <Search size={18} />
                        <input
                            type="text"
                            placeholder={
                                isClubesTab
                                    ? 'Buscar club por nombre o sigla...'
                                    : isAtletasTab
                                      ? 'Buscar atleta por nombre, DNI o club...'
                                      : isEventosTab
                                        ? 'Buscar por atleta, DNI, club o evento...'
                                      : isAvisosTab
                                        ? 'Buscar aviso por club, atleta, comprobante o medio de pago...'
                                        : 'Buscar recibo por club, atleta, referencia o notas...'
                            }
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="pagos-club-filter">
                        <Building2 size={17} aria-hidden="true" />
                        <select
                            aria-label="Filtrar por club"
                            value={clubFilter}
                            onChange={(e) => setClubFilter(e.target.value)}
                        >
                            <option value="">Todos los clubes</option>
                            {clubFilterOptions.map((club) => (
                                <option key={club.id} value={club.id}>{club.nombre}</option>
                            ))}
                            {(atletas.some((a) => !a.idClub) || cobrosEvento.cobros.some((c) => !c.idClub) || clubFilter === 'sin-club') && (
                                <option value="sin-club">Sin club (agente libre)</option>
                            )}
                        </select>
                    </div>
                    {isAvisosTab && (
                        <div className="pagos-filter-group">
                            <button
                                type="button"
                                className={`pagos-filter-btn ${avisoFilter === 'pendientes' ? 'active' : ''}`}
                                onClick={() => setAvisoFilter('pendientes')}
                            >
                                Pendientes ({avisosPendientesCount})
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${avisoFilter === 'aprobados' ? 'active' : ''}`}
                                onClick={() => setAvisoFilter('aprobados')}
                            >
                                Aprobados
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${avisoFilter === 'rechazados' ? 'active' : ''}`}
                                onClick={() => setAvisoFilter('rechazados')}
                            >
                                Rechazados
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${avisoFilter === 'todos' ? 'active' : ''}`}
                                onClick={() => setAvisoFilter('todos')}
                            >
                                Todos
                            </button>
                        </div>
                    )}
                    {isAtletasTab && (
                        <div className="pagos-filter-group">
                            <button
                                type="button"
                                className={`pagos-filter-btn ${atletaFilter === 'deudores' ? 'active' : ''}`}
                                onClick={() => setAtletaFilter('deudores')}
                            >
                                Con deuda
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${atletaFilter === 'alDia' ? 'active' : ''}`}
                                onClick={() => setAtletaFilter('alDia')}
                            >
                                Al día
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${atletaFilter === 'todos' ? 'active' : ''}`}
                                onClick={() => setAtletaFilter('todos')}
                            >
                                Todos
                            </button>
                        </div>
                    )}
                    {isRecibosTab && (
                        <div className="pagos-filter-group">
                            <button
                                type="button"
                                className={`pagos-filter-btn ${reciboTipoFilter === 'todos' ? 'active' : ''}`}
                                onClick={() => setReciboTipoFilter('todos')}
                            >
                                Todos
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${reciboTipoFilter === 'clubes' ? 'active' : ''}`}
                                onClick={() => setReciboTipoFilter('clubes')}
                            >
                                Clubes
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${reciboTipoFilter === 'atletas' ? 'active' : ''}`}
                                onClick={() => setReciboTipoFilter('atletas')}
                            >
                                Atletas
                            </button>
                            <button
                                type="button"
                                className={`pagos-filter-btn ${reciboTipoFilter === 'eventos' ? 'active' : ''}`}
                                onClick={() => setReciboTipoFilter('eventos')}
                            >
                                Eventos
                            </button>
                        </div>
                    )}
                    {isRecibosTab && reciboAtletaId != null && (
                        <button
                            type="button"
                            className="pagos-filter-btn active"
                            onClick={() => {
                                setReciboAtletaId(null);
                                setSearchTerm('');
                            }}
                        >
                            Quitar filtro de atleta
                        </button>
                    )}
                    {isRecibosTab && selectedReciboIds.length > 0 && (
                        <Button
                            variant="danger"
                            size="sm"
                            icon={Trash2}
                            onClick={() => askDeleteRecibos(selectedReciboIds)}
                            disabled={deletingRecibos}
                        >
                            Borrar seleccionados ({selectedReciboIds.length})
                        </Button>
                    )}
                </div>

                {loading ? (
                    <div className="pagos-loading">
                        {isClubesTab && 'Cargando clubes...'}
                        {isAtletasTab && 'Cargando atletas...'}
                        {isAvisosTab && 'Cargando avisos de pago...'}
                        {isEventosTab && 'Cargando pagos de eventos...'}
                        {isRecibosTab && 'Cargando recibos...'}
                    </div>
                ) : isEventosTab ? (
                    <PagosEventos
                        key={eventoCobroInicial ? `${eventoCobroInicial.participanteId}-${eventoCobroInicial.id}` : 'eventos'}
                        data={cobrosEvento}
                        error={errorCobrosEvento}
                        onReload={() => Promise.all([loadCobrosEvento(), loadHistorial()])}
                        searchTerm={searchTerm}
                        clubFilter={clubFilter}
                        initialEvento={eventoCobroInicial?.eventoId || ''}
                        initialParticipante={eventoCobroInicial?.participanteId ?? null}
                        onClearParticipante={() => setEventoCobroInicial(null)}
                    />
                ) : isAvisosTab ? (
                    <div className="pagos-avisos-list">
                        {filteredAvisos.length === 0 ? (
                            <div className="pagos-empty">
                                {avisoFilter === 'pendientes'
                                    ? 'No hay avisos de pago pendientes de corroboración.'
                                    : 'No se encontraron avisos con los filtros aplicados.'}
                            </div>
                        ) : (
                            filteredAvisos.map((aviso) => {
                                const estado = Number(aviso.estado ?? 0);
                                const atletasAviso = Array.isArray(aviso.atletas) ? aviso.atletas : [];
                                const isBusy = reviewingAviso === aviso.id;
                                return (
                                    <div key={aviso.id} className={`aviso-card aviso-estado-${estado}`}>
                                        <div className="aviso-card-head">
                                            <div>
                                                <div className="aviso-card-title">
                                                    <strong>{aviso.clubNombre}</strong>
                                                    <span className="aviso-id">Aviso #{aviso.id}</span>
                                                    <span
                                                        className={`pagos-badge ${
                                                            estado === 1
                                                                ? 'pagos-badge-ok'
                                                                : estado === 2
                                                                  ? 'pagos-badge-debt'
                                                                  : 'pagos-badge-pending'
                                                        }`}
                                                    >
                                                        {aviso.estadoLabel || (estado === 1 ? 'Aprobado' : estado === 2 ? 'Rechazado' : 'Pendiente')}
                                                    </span>
                                                </div>
                                                <div className="aviso-card-meta">
                                                    Enviado el {formatFecha(aviso.fechaEnvio)} · por {aviso.enviadoPor || 'Club'}
                                                </div>
                                            </div>
                                            <div className="aviso-card-monto">
                                                <span>Monto informado</span>
                                                <strong>{formatMonto(aviso.montoInformado)}</strong>
                                            </div>
                                        </div>

                                        <div className="aviso-card-details">
                                            <div>
                                                <span className="aviso-detail-label">Medio de pago</span>
                                                <strong>{aviso.medioPago}</strong>
                                            </div>
                                            <div>
                                                <span className="aviso-detail-label">Comprobante / Referencia</span>
                                                <strong>{aviso.referencia}</strong>
                                            </div>
                                            <div>
                                                <span className="aviso-detail-label">Conceptos incluidos</span>
                                                <div className="aviso-conceptos">
                                                    {aviso.incluyeAfiliacionClub && (
                                                        <span className="aviso-chip aviso-chip-club">
                                                            Afiliación anual del club
                                                        </span>
                                                    )}
                                                    {atletasAviso.length > 0 && (
                                                        <span className="aviso-chip aviso-chip-atletas">
                                                            {atletasAviso.length} atleta{atletasAviso.length === 1 ? '' : 's'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {atletasAviso.length > 0 && (
                                            <div className="aviso-atletas-box">
                                                <span className="aviso-detail-label">
                                                    Atletas incluidos ({atletasAviso.length})
                                                </span>
                                                <div className="aviso-atletas-chips">
                                                    {atletasAviso.map((a) => (
                                                        <span key={a.participanteId} className="aviso-atleta-pill">
                                                            {a.nombreCompleto}
                                                            {a.documento ? ` · ${a.documento}` : ''}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {aviso.notas && (
                                            <p className="aviso-notas">
                                                <strong>Detalle del club:</strong> {aviso.notas}
                                            </p>
                                        )}

                                        {aviso.comprobanteUrl && (() => {
                                            const esPdf = isPdfAttachment(
                                                aviso.comprobanteUrl,
                                                aviso.comprobanteContentType,
                                                aviso.comprobanteNombre
                                            );
                                            const openViewer = () =>
                                                setViewerComprobante({
                                                    url: aviso.comprobanteUrl,
                                                    nombre: aviso.comprobanteNombre || `Comprobante aviso #${aviso.id}`,
                                                    contentType: aviso.comprobanteContentType,
                                                });
                                            return (
                                                <div className="aviso-comprobante-box">
                                                    {!esPdf ? (
                                                        <button
                                                            type="button"
                                                            className="aviso-comprobante-thumb-btn"
                                                            onClick={openViewer}
                                                            title="Ampliar comprobante"
                                                        >
                                                            <img
                                                                src={aviso.comprobanteUrl}
                                                                alt="Comprobante adjunto"
                                                                className="aviso-comprobante-thumb"
                                                            />
                                                        </button>
                                                    ) : (
                                                        <div className="aviso-comprobante-pdf-badge">
                                                            <FileText size={20} />
                                                        </div>
                                                    )}
                                                    <div className="aviso-comprobante-meta">
                                                        <span className="aviso-detail-label">Comprobante adjunto</span>
                                                        <strong>{aviso.comprobanteNombre || 'Archivo adjunto'}</strong>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="aviso-comprobante-view-btn"
                                                        onClick={openViewer}
                                                    >
                                                        <Eye size={14} /> Ver comprobante
                                                    </button>
                                                </div>
                                            );
                                        })()}

                                        {estado === 2 && aviso.motivoRechazo && (
                                            <p className="aviso-rechazo-motivo">
                                                <strong>Motivo de rechazo:</strong> {aviso.motivoRechazo}
                                            </p>
                                        )}

                                        <div className="aviso-card-footer">
                                            {estado === 0 ? (
                                                <>
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        icon={XCircle}
                                                        disabled={isBusy}
                                                        onClick={() => {
                                                            setRejectMotivo('');
                                                            setRejectAvisoModal(aviso);
                                                        }}
                                                    >
                                                        Rechazar
                                                    </Button>
                                                    <Button
                                                        variant="primary"
                                                        size="sm"
                                                        icon={Check}
                                                        isLoading={isBusy}
                                                        disabled={isBusy}
                                                        onClick={() => setConfirmApproveAviso(aviso)}
                                                    >
                                                        Confirmar y aprobar pago
                                                    </Button>
                                                </>
                                            ) : (
                                                <span className="aviso-revision-info">
                                                    Revisado por <strong>{aviso.revisadoPor || 'Admin'}</strong>
                                                    {aviso.fechaRevision ? ` · ${formatFecha(aviso.fechaRevision)}` : ''}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                ) : isClubesTab ? (
                    <div className="pagos-table-wrap">
                        <table className="pagos-table">
                            <thead>
                                <tr>
                                    <th>Club</th>
                                    <th>Federación</th>
                                    <th>Estado Afiliación</th>
                                    <th>Interruptor Rápido</th>
                                    <th style={{ textAlign: 'center' }}>Registrar Cobro</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredClubes.length === 0 ? (
                                    <tr className="pagos-empty-row">
                                        <td colSpan={5} data-label="">
                                            <div className="pagos-empty">No se encontraron clubes.</div>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredClubes.map((club) => (
                                        <tr key={club.idClub}>
                                            <td data-label="Club">
                                                <div className="pagos-club-name">
                                                    <strong>{club.nombre}</strong>
                                                    <span>{club.siglas || 'SIN SIGLA'}</span>
                                                </div>
                                            </td>
                                            <td data-label="Federación">
                                                {club.federacionNombre || (
                                                    <span style={{ color: '#f59e0b', fontWeight: 600 }}>
                                                        Sin federación
                                                    </span>
                                                )}
                                            </td>
                                            <td data-label="Estado">
                                                <span
                                                    className={`pagos-badge ${
                                                        club.pagoAfiliacionAlDia
                                                            ? 'pagos-badge-ok'
                                                            : 'pagos-badge-debt'
                                                    }`}
                                                >
                                                    {club.pagoAfiliacionAlDia ? (
                                                        <CheckCircle2 size={12} />
                                                    ) : (
                                                        <AlertCircle size={12} />
                                                    )}
                                                    {club.pagoAfiliacionAlDia
                                                        ? 'Al Día'
                                                        : 'Deudor'}
                                                </span>
                                                {club.fechaVencimientoAfiliacion && (
                                                    <div style={{ fontSize: '0.75rem', marginTop: 4, color: 'var(--text-secondary)' }}>
                                                        {club.pagoAfiliacionAlDia ? 'Vence' : 'Venció'}: {formatDia(club.fechaVencimientoAfiliacion)}
                                                    </div>
                                                )}
                                            </td>
                                            <td data-label="Al día">
                                                <label className="pagos-toggle" title="Cambiar estado de afiliación">
                                                    <input
                                                        type="checkbox"
                                                        checked={club.pagoAfiliacionAlDia}
                                                        disabled={togglingId === `club-${club.idClub}`}
                                                        onChange={() => handleToggleClub(club)}
                                                    />
                                                    <span className="pagos-toggle-slider" />
                                                </label>
                                            </td>
                                            <td data-label="Cobro">
                                                <button
                                                    type="button"
                                                    className="pagos-btn-recibo"
                                                    onClick={() => handleOpenRegistrarClub(club)}
                                                >
                                                    <Plus size={14} /> Registrar Recibo
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                ) : isAtletasTab ? (
                    <div className="pagos-table-wrap">
                        <table className="pagos-table">
                            <thead>
                                <tr>
                                    <th className="sortable-header" onClick={() => requestAtletaSort('nombre')} style={{ cursor: 'pointer' }}>
                                        <div className="header-content">
                                            Nombre
                                            {atletaSortConfig.key === 'nombre' ? (atletaSortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestAtletaSort('apellido')} style={{ cursor: 'pointer' }}>
                                        <div className="header-content">
                                            Apellido
                                            {atletaSortConfig.key === 'apellido' ? (atletaSortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th>Club</th>
                                    <th>Debe</th>
                                    <th>Estado</th>
                                    <th>Marcar pago</th>
                                    <th style={{ textAlign: 'center' }}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sortedFilteredAtletas.length === 0 ? (
                                    <tr className="pagos-empty-row">
                                        <td colSpan={7} data-label="">
                                            <div className="pagos-empty">
                                                {atletaFilter === 'deudores'
                                                    ? 'No hay atletas con deuda.'
                                                    : 'No se encontraron atletas.'}
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    sortedFilteredAtletas.map((atleta) => {
                                        const debe = getDebeLabel(atleta.estadoPago);
                                        const cantRecibos = recibosAtletas.filter(
                                            (r) => Number(r.participanteId) === Number(atleta.participanteId)
                                        ).length;
                                        return (
                                            <tr key={atleta.participanteId}>
                                                <td data-label="Nombre">
                                                    <div className="pagos-club-name">
                                                        <strong>{getPersonNombre(atleta) || '-'}</strong>
                                                        <span>DNI {atleta.documento}</span>
                                                    </div>
                                                </td>
                                                <td data-label="Apellido">
                                                    <strong>{getPersonApellido(atleta) || '-'}</strong>
                                                </td>
                                                <td data-label="Club">{atleta.nombreClub}</td>
                                                <td data-label="Debe">
                                                    <div className="ce-athlete-debts">
                                                        {(debe.tone !== 'ok' || !getCobrosAtleta(atleta).some(esDeudaEvento)) && (
                                                            <span className={`pagos-debe pagos-debe-${debe.tone}`}>
                                                                {debe.text}
                                                            </span>
                                                        )}
                                                        <DeudasEventosAtleta
                                                            cobros={getCobrosAtleta(atleta)}
                                                            onOpen={(c) => {
                                                                setEventoCobroInicial(c);
                                                                setSearchTerm('');
                                                                setActiveTab('eventos');
                                                            }}
                                                        />
                                                        {getCobrosAtleta(atleta).some((c) => c.pagado) && (
                                                            <details className="pagos-eventos-abonados">
                                                                <summary>
                                                                    {getCobrosAtleta(atleta).filter((c) => c.pagado).length} evento(s) pagado(s)
                                                                </summary>
                                                                {getCobrosAtleta(atleta).filter((c) => c.pagado).map((c) => (
                                                                    <div key={c.id}>
                                                                        {c.eventoNombre}: {formatMontoEvento(c.montoPagado ?? c.monto)}
                                                                    </div>
                                                                ))}
                                                            </details>
                                                        )}
                                                    </div>
                                                </td>
                                                <td data-label="Estado">
                                                    <span
                                                        className={`pagos-badge pagos-badge-${getEstadoPagoColor(atleta.estadoPago)}`}
                                                    >
                                                        {getEstadoPagoLabel(atleta.estadoPago)}
                                                    </span>
                                                    {atleta.fechaVencimientoAfiliacion && (
                                                        <div style={{ fontSize: '0.75rem', marginTop: 4, color: 'var(--text-secondary)' }}>
                                                            {atleta.alDia ? 'Vence' : 'Venció'}: {formatDia(atleta.fechaVencimientoAfiliacion)}
                                                        </div>
                                                    )}
                                                </td>
                                                <td data-label="Marcar pago">
                                                    <label
                                                        className="pagos-toggle"
                                                        title={
                                                            atleta.alDia
                                                                ? 'Marcar como deudor (cuota pendiente)'
                                                                : 'Marcar al día (sin deuda)'
                                                        }
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={atleta.alDia}
                                                            disabled={togglingId === `atleta-${atleta.participanteId}`}
                                                            onChange={() => handleToggleAtleta(atleta)}
                                                        />
                                                        <span className="pagos-toggle-slider" />
                                                    </label>
                                                </td>
                                                <td data-label="Acciones">
                                                    <div className="pagos-actions">
                                                        <button
                                                            type="button"
                                                            className="pagos-btn-recibo"
                                                            onClick={() => handleOpenRegistrarAtleta(atleta)}
                                                        >
                                                            <Plus size={14} /> Registrar
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="pagos-btn-historial"
                                                            onClick={() => openRecibosAtleta(atleta)}
                                                            title="Ver recibos del atleta"
                                                        >
                                                            <Receipt size={14} />
                                                            {cantRecibos > 0 ? ` ${cantRecibos}` : ''}
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="pagos-table-wrap">
                        <table className="pagos-table">
                            <thead>
                                <tr>
                                    <th style={{ width: 42 }}>
                                        <input
                                            type="checkbox"
                                            className="pagos-check"
                                            checked={allVisibleSelected}
                                            onChange={toggleSelectAllRecibos}
                                            title="Seleccionar todos los visibles"
                                            aria-label="Seleccionar todos los recibos visibles"
                                        />
                                    </th>
                                    <th>Fecha</th>
                                    <th>Beneficiario</th>
                                    <th>Concepto</th>
                                    <th>Monto</th>
                                    <th>Referencia</th>
                                    <th>Registrado por</th>
                                    <th>Notas</th>
                                    <th style={{ textAlign: 'center' }}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRecibos.length === 0 ? (
                                    <tr className="pagos-empty-row">
                                        <td colSpan={9} data-label="">
                                            <div className="pagos-empty">
                                                {reciboAtletaId != null
                                                    ? 'Este atleta aún no tiene recibos registrados.'
                                                    : 'No hay recibos registrados todavía.'}
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRecibos.map((recibo) => {
                                        const beneficiario = getReciboBeneficiario(recibo);
                                        const esAtleta = recibo.tipoPago === 'AtletaAfiliacion';
                                        const isSelected = selectedReciboIds.includes(recibo.id);
                                        const busy = exportingReciboId === recibo.id;
                                        return (
                                            <tr
                                                key={recibo.id}
                                                className={isSelected ? 'pagos-row-selected' : undefined}
                                            >
                                                <td data-label="Seleccionar">
                                                    <input
                                                        type="checkbox"
                                                        className="pagos-check"
                                                        checked={isSelected}
                                                        onChange={() => toggleSelectRecibo(recibo.id)}
                                                        aria-label={`Seleccionar recibo ${recibo.id}`}
                                                    />
                                                </td>
                                                <td data-label="Fecha">{formatFecha(recibo.fechaPago)}</td>
                                                <td data-label="Beneficiario">
                                                    {esAtleta && recibo.participanteId != null ? (
                                                        <button
                                                            type="button"
                                                            className="pagos-link-atleta"
                                                            onClick={() => {
                                                                setReciboAtletaId(recibo.participanteId);
                                                                setSearchTerm('');
                                                            }}
                                                        >
                                                            {beneficiario}
                                                        </button>
                                                    ) : (
                                                        <strong>{beneficiario}</strong>
                                                    )}
                                                </td>
                                                <td data-label="Concepto">
                                                    <span
                                                        className={`pagos-badge ${
                                                            recibo.tipoPago === 'ClubAfiliacion'
                                                                ? 'pagos-badge-ok'
                                                                : recibo.tipoPago === 'AtletaAfiliacion'
                                                                  ? 'pagos-badge-secondary'
                                                                  : 'pagos-badge-warning'
                                                        }`}
                                                    >
                                                        {tipoPagoLabel(recibo.tipoPago)}
                                                    </span>
                                                    {recibo.tipoPago === 'InscripcionEvento' && recibo.eventoNombre && (
                                                        <div style={{ fontSize: '0.75rem', marginTop: 4, color: 'var(--text-secondary)' }}>
                                                            {recibo.eventoNombre}
                                                        </div>
                                                    )}
                                                </td>
                                                <td data-label="Monto">
                                                    <strong className="pagos-monto">
                                                        {formatMonto(recibo.monto)}
                                                    </strong>
                                                </td>
                                                <td data-label="Referencia">{recibo.referencia}</td>
                                                <td data-label="Registrado por">{recibo.registradoPor}</td>
                                                <td data-label="Notas">
                                                    <span className="pagos-notas" title={recibo.notas || undefined}>
                                                        {recibo.notas || '—'}
                                                    </span>
                                                </td>
                                                <td data-label="Acciones">
                                                    <div className="pagos-recibo-actions">
                                                        {recibo.comprobanteUrl && (
                                                            <button
                                                                type="button"
                                                                className="pagos-btn-icon pagos-btn-comprobante"
                                                                title="Ver comprobante adjunto"
                                                                onClick={() =>
                                                                    setViewerComprobante({
                                                                        url: recibo.comprobanteUrl,
                                                                        nombre:
                                                                            recibo.comprobanteNombre ||
                                                                            `Comprobante recibo #${recibo.id}`,
                                                                        contentType: null,
                                                                    })
                                                                }
                                                            >
                                                                {isPdfAttachment(
                                                                    recibo.comprobanteUrl,
                                                                    null,
                                                                    recibo.comprobanteNombre
                                                                ) ? (
                                                                    <FileText size={14} />
                                                                ) : (
                                                                    <ImageIcon size={14} />
                                                                )}
                                                                <span>Comprobante</span>
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            className="pagos-btn-icon"
                                                            title="Exportar PDF"
                                                            onClick={() => runReciboAction(recibo, 'pdf')}
                                                            disabled={busy || deletingRecibos}
                                                        >
                                                            <FileDown size={14} />
                                                            <span>PDF</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="pagos-btn-icon"
                                                            title="Imprimir"
                                                            onClick={() => runReciboAction(recibo, 'print')}
                                                            disabled={busy || deletingRecibos}
                                                        >
                                                            <Printer size={14} />
                                                            <span>Imprimir</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="pagos-btn-icon pagos-btn-share"
                                                            title="Compartir recibo"
                                                            onClick={() => runReciboAction(recibo, 'share')}
                                                            disabled={busy || deletingRecibos}
                                                        >
                                                            <Share2 size={14} />
                                                            <span>Compartir</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="pagos-btn-delete"
                                                            title="Borrar recibo"
                                                            onClick={() => askDeleteRecibos([recibo.id])}
                                                            disabled={deletingRecibos || busy}
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <RegistrarPagoModal
                isOpen={modalOpen}
                onClose={() => {
                    setModalOpen(false);
                    setModalClub(null);
                    setModalAtleta(null);
                }}
                onSubmit={handleRegistrarPago}
                paymentType={modalAtleta ? 'AtletaAfiliacion' : 'ClubAfiliacion'}
                entityName={modalAtleta?.nombrePersona || modalClub?.nombre || ''}
                defaultMonto={
                    modalAtleta
                        ? Number(federacion?.tarifaAtleta ?? federacion?.TarifaAtleta ?? 0)
                        : Number(federacion?.tarifaClub ?? federacion?.TarifaClub ?? 0)
                }
            />

            <ConfirmationModal
                isOpen={Boolean(confirmApproveAviso)}
                onClose={() => {
                    if (reviewingAviso) return;
                    setConfirmApproveAviso(null);
                }}
                onConfirm={handleConfirmApproveAviso}
                title="Confirmar y aprobar pago"
                message={
                    confirmApproveAviso
                        ? `¿Confirmás que recibiste ${formatMonto(confirmApproveAviso.montoInformado)} (${confirmApproveAviso.medioPago}, Ref: ${confirmApproveAviso.referencia}) de ${confirmApproveAviso.clubNombre}? Se actualizará a Pagado ` +
                          [
                              confirmApproveAviso.cantidadAtletas > 0
                                  ? `${confirmApproveAviso.cantidadAtletas} atleta${confirmApproveAviso.cantidadAtletas === 1 ? '' : 's'}`
                                  : null,
                              confirmApproveAviso.incluyeAfiliacionClub ? 'la afiliación anual del club' : null,
                          ]
                              .filter(Boolean)
                              .join(' y ') +
                          ' y se generarán los recibos.'
                        : ''
                }
                confirmText="Sí, aprobar y actualizar estados"
                type="success"
                isLoading={Boolean(reviewingAviso)}
            />

            <Modal
                isOpen={Boolean(rejectAvisoModal)}
                onClose={() => {
                    if (reviewingAviso) return;
                    setRejectAvisoModal(null);
                    setRejectMotivo('');
                }}
                title={rejectAvisoModal ? `Rechazar aviso #${rejectAvisoModal.id}` : 'Rechazar aviso'}
                size="small"
                footer={
                    <div className="pagos-modal-footer">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                                setRejectAvisoModal(null);
                                setRejectMotivo('');
                            }}
                            disabled={Boolean(reviewingAviso)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            onClick={handleConfirmRejectAviso}
                            isLoading={Boolean(reviewingAviso)}
                            disabled={Boolean(reviewingAviso) || !rejectMotivo.trim()}
                        >
                            Confirmar rechazo
                        </Button>
                    </div>
                }
            >
                <div className="pagos-modal-form">
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                        Indicá el motivo (ej. comprobante no acreditado o monto incompleto). Se le enviará un mensaje al club para que pueda revisarlo.
                    </p>
                    <label className="pagos-field">
                        <span>Motivo del rechazo</span>
                        <textarea
                            rows={3}
                            value={rejectMotivo}
                            onChange={(e) => setRejectMotivo(e.target.value)}
                            placeholder="Ej. No figura la transferencia en la cuenta bancaria..."
                            required
                        />
                    </label>
                </div>
            </Modal>

            <Modal
                isOpen={Boolean(viewerComprobante)}
                onClose={() => setViewerComprobante(null)}
                title={viewerComprobante?.nombre || 'Comprobante de pago'}
                size="large"
                footer={
                    viewerComprobante ? (
                        <div className="aviso-viewer-footer">
                            <a
                                href={viewerComprobante.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="aviso-viewer-open-link"
                            >
                                <ExternalLink size={15} /> Abrir en nueva pestaña
                            </a>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setViewerComprobante(null)}
                            >
                                Cerrar
                            </Button>
                        </div>
                    ) : null
                }
            >
                {viewerComprobante && (
                    <div className="aviso-viewer-body">
                        {isPdfAttachment(
                            viewerComprobante.url,
                            viewerComprobante.contentType,
                            viewerComprobante.nombre
                        ) ? (
                            <iframe
                                src={viewerComprobante.url}
                                title={viewerComprobante.nombre}
                                className="aviso-viewer-pdf"
                            />
                        ) : (
                            <img
                                src={viewerComprobante.url}
                                alt={viewerComprobante.nombre}
                                className="aviso-viewer-img"
                            />
                        )}
                    </div>
                )}
            </Modal>

            <ConfirmationModal
                isOpen={confirmDelete.isOpen}
                onClose={() => {
                    if (deletingRecibos) return;
                    setConfirmDelete({ isOpen: false, ids: [], message: '' });
                }}
                onConfirm={handleConfirmDeleteRecibos}
                title={confirmDelete.ids.length > 1 ? 'Borrar recibos' : 'Borrar recibo'}
                message={confirmDelete.message}
                confirmText={confirmDelete.ids.length > 1 ? 'Borrar seleccionados' : 'Borrar'}
                type="danger"
                isLoading={deletingRecibos}
            />
        </div>
    );
};

export default PagosClubes;
