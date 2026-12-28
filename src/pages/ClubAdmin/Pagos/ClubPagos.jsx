import { formatDia } from '../../../utils/vigencia';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
    DollarSign,
    Users,
    Building2,
    Send,
    Search,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    Clock,
    CreditCard,
    Copy,
    Check,
    CheckSquare,
    Square,
    History,
    Upload,
    FileText,
    Image as ImageIcon,
    X,
    Eye,
    ExternalLink,
} from 'lucide-react';
import { api } from '../../../services/api';
import PagoService from '../../../services/pagoService';
import { PagosEventosAutonomo } from '../../../components/common/PagosEventos';
import { useAuth } from '../../../context/AuthContext';
import { pick, getClubId, sameClubId } from '../../../utils/apiHelpers';
import { matchesSearch } from '../../../utils/searchUtils';
import { getEstadoPagoLabel, getEstadoPagoColor, getCategoriaLabel } from '../../../utils/enums';
import { notifyUnreadMessagesChanged } from '../../../hooks/useUnreadMessages';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import Modal from '../../../components/common/Modal';
import PageHeader from '../../../components/common/PageHeader';
import notify from '../../../services/notify';
import './ClubPagos.css';

const MAX_COMPROBANTE_BYTES = 6 * 1024 * 1024;
const ALLOWED_COMPROBANTE_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
];

const isPdfAttachment = (url, contentType, nombre) => {
    if (contentType && contentType.toLowerCase().includes('pdf')) return true;
    if (nombre && nombre.toLowerCase().endsWith('.pdf')) return true;
    if (url && (url.toLowerCase().includes('.pdf') || url.startsWith('data:application/pdf'))) return true;
    return false;
};

const formatFileSize = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const MEDIOS_PAGO = [
    'Transferencia bancaria',
    'Depósito bancario',
    'Mercado Pago',
    'Efectivo',
    'Cheque',
    'Otro',
];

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

const formatCategoria = (a) => {
    const nombre = pick(a, 'categoriaNombre', 'CategoriaNombre');
    if (nombre) return nombre;
    const cat = pick(a, 'categoria', 'Categoria');
    if (cat != null && cat !== '') return getCategoriaLabel(cat);
    return '—';
};

const normalizeAtleta = (a) => {
    const persona = a?.participante ?? a?.Participante ?? a?.persona ?? a?.Persona ?? {};
    const flatNombre = pick(a, 'nombrePersona', 'NombrePersona');
    const nestedNombre = `${pick(persona, 'nombre', 'Nombre') || ''} ${pick(persona, 'apellido', 'Apellido') || ''}`.trim();
    const estadoPago = Number(pick(a, 'estadoPago', 'EstadoPago') ?? 0);
    return {
        participanteId: Number(pick(a, 'participanteId', 'ParticipanteId', 'idPersona', 'IdPersona')),
        nombrePersona: (flatNombre && String(flatNombre).trim()) || nestedNombre || 'Atleta',
        documento: pick(a, 'documento', 'Documento', 'dni', 'Dni') || pick(persona, 'documento', 'Documento', 'dni', 'Dni') || '-',
        categoria: formatCategoria(a),
        estadoPago,
        alDia: estadoPago === 1,
    };
};

const ClubPagos = () => {
    const { user } = useAuth();
    const clubId = getClubId(user);
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const preselectAfiliacion =
        searchParams.get('concepto') === 'afiliacion' ||
        Boolean(location.state?.preselectAfiliacion);

    const [activeTab, setActiveTab] = useState('informar');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [club, setClub] = useState(null);
    const [federacion, setFederacion] = useState(null);
    const [atletas, setAtletas] = useState([]);
    const [avisos, setAvisos] = useState([]);

    const [searchTerm, setSearchTerm] = useState('');
    const [selectedIds, setSelectedIds] = useState([]);
    const [incluyeClub, setIncluyeClub] = useState(preselectAfiliacion);

    const [monto, setMonto] = useState('');
    const [montoManual, setMontoManual] = useState(false);

    useEffect(() => {
        if (preselectAfiliacion) {
            setActiveTab('informar');
            setIncluyeClub(true);
            setSelectedIds([]);
            setMontoManual(false);
        }
    }, [preselectAfiliacion]);
    const [medioPago, setMedioPago] = useState(MEDIOS_PAGO[0]);
    const [referencia, setReferencia] = useState('');
    const [notas, setNotas] = useState('');
    const [comprobanteFile, setComprobanteFile] = useState(null);
    const [comprobantePreviewUrl, setComprobantePreviewUrl] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [viewerComprobante, setViewerComprobante] = useState(null);
    const fileInputRef = useRef(null);
    const [submitting, setSubmitting] = useState(false);
    const [copiedCbu, setCopiedCbu] = useState(false);

    useEffect(() => {
        if (!comprobanteFile || !comprobanteFile.type?.startsWith('image/')) {
            setComprobantePreviewUrl(null);
            return undefined;
        }
        const objectUrl = URL.createObjectURL(comprobanteFile);
        setComprobantePreviewUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [comprobanteFile]);

    const handleSelectComprobante = (file) => {
        if (!file) return;
        const mime = (file.type || '').toLowerCase();
        const ext = (file.name || '').toLowerCase();
        const validExt = /\.(jpe?g|png|webp|gif|pdf)$/.test(ext);
        if (!ALLOWED_COMPROBANTE_TYPES.includes(mime) && !validExt) {
            notify.warning('Formato no permitido. Subí una imagen (JPG, PNG, WEBP, GIF) o un PDF.');
            return;
        }
        if (file.size > MAX_COMPROBANTE_BYTES) {
            notify.warning('El archivo supera el máximo permitido de 6 MB.');
            return;
        }
        setComprobanteFile(file);
    };

    const clearComprobante = () => {
        setComprobanteFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const loadAll = useCallback(async () => {
        if (!clubId) return;

        const [clubData, atletasData, avisosData] = await Promise.all([
            api.get(`/Club/${clubId}`).catch(() => null),
            api.get('/Atleta').catch(() => []),
            PagoService.getAvisos().catch(() => []),
        ]);

        setClub(clubData);

        const rawAtletas = Array.isArray(atletasData) ? atletasData : [];
        const delClub = rawAtletas
            .filter((a) => sameClubId(a, clubId))
            .map(normalizeAtleta)
            .filter((a) => Number.isFinite(a.participanteId) && a.participanteId > 0)
            .sort((a, b) => a.nombrePersona.localeCompare(b.nombrePersona, 'es'));
        setAtletas(delClub);

        setAvisos(Array.isArray(avisosData) ? avisosData : []);

        const fedId =
            pick(clubData, 'idFederacion', 'IdFederacion', 'federacionId', 'FederacionId') ||
            user?.idFederacion ||
            null;
        if (fedId) {
            const fedData = await api.get(`/Federaciones/${fedId}`).catch(() => null);
            setFederacion(fedData);
        } else {
            const feds = await api.get('/Federaciones').catch(() => []);
            if (Array.isArray(feds) && feds.length > 0) setFederacion(feds[0]);
        }
    }, [clubId, user?.idFederacion]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                await loadAll();
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [loadAll]);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await loadAll();
        } finally {
            setRefreshing(false);
        }
    };

    const tarifaAtleta = Number(pick(federacion, 'tarifaAtleta', 'TarifaAtleta') ?? 0) || 0;
    const tarifaClub = Number(pick(federacion, 'tarifaClub', 'TarifaClub') ?? 0) || 0;
    const clubAlDia = pick(club, 'pagoAfiliacionAlDia', 'PagoAfiliacionAlDia') !== false;

    const atletasAdeudados = useMemo(
        () => atletas.filter((a) => !a.alDia),
        [atletas]
    );

    const pendingAtletaIds = useMemo(() => {
        const set = new Set();
        avisos
            .filter((av) => Number(av.estado ?? 0) === 0)
            .forEach((av) => {
                (av.atletas || []).forEach((a) => set.add(Number(a.participanteId)));
            });
        return set;
    }, [avisos]);

    const clubTieneAvisoPendiente = useMemo(
        () => avisos.some((av) => Number(av.estado ?? 0) === 0 && av.incluyeAfiliacionClub),
        [avisos]
    );

    const filteredAdeudados = useMemo(() => {
        if (!searchTerm.trim()) return atletasAdeudados;
        return atletasAdeudados.filter((a) =>
            matchesSearch(searchTerm, a.nombrePersona, a.documento, a.categoria)
        );
    }, [atletasAdeudados, searchTerm]);

    // Mantener seleccionados solo IDs que siguen adeudados
    useEffect(() => {
        const validSet = new Set(atletasAdeudados.map((a) => a.participanteId));
        setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
    }, [atletasAdeudados]);

    const montoSugerido = useMemo(() => {
        const subAtletas = selectedIds.length * tarifaAtleta;
        const subClub = incluyeClub ? tarifaClub : 0;
        return Number((subAtletas + subClub).toFixed(2));
    }, [selectedIds.length, tarifaAtleta, incluyeClub, tarifaClub]);

    useEffect(() => {
        if (!montoManual) {
            setMonto(montoSugerido > 0 ? String(montoSugerido) : '');
        }
    }, [montoSugerido, montoManual]);

    const toggleAtleta = (id) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const selectAllVisible = () => {
        const visibleIds = filteredAdeudados.map((a) => a.participanteId);
        setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    };

    const selectAllAdeudados = () => {
        setSelectedIds(atletasAdeudados.map((a) => a.participanteId));
    };

    const clearSelection = () => {
        setSelectedIds([]);
        setIncluyeClub(false);
        setMontoManual(false);
    };

    const allAdeudadosSelected =
        atletasAdeudados.length > 0 && selectedIds.length === atletasAdeudados.length;

    const handleCopyCbu = async () => {
        const cbu = pick(federacion, 'numeroCuenta', 'NumeroCuenta');
        if (!cbu) return;
        try {
            await navigator.clipboard.writeText(cbu);
            setCopiedCbu(true);
            setTimeout(() => setCopiedCbu(false), 1800);
        } catch {
            notify.info(`Cuenta / CBU: ${cbu}`);
        }
    };

    const handleEnviarAviso = async (e) => {
        e.preventDefault();

        if (!incluyeClub && selectedIds.length === 0) {
            notify.warning('Seleccioná al menos un atleta adeudado o la afiliación del club.');
            return;
        }

        const parsedMonto = parseFloat(monto);
        if (!Number.isFinite(parsedMonto) || parsedMonto <= 0) {
            notify.warning('Ingresá un monto abonado válido mayor a 0.');
            return;
        }

        if (!referencia.trim()) {
            notify.warning('Ingresá el número de comprobante o referencia del pago.');
            return;
        }

        setSubmitting(true);
        try {
            await PagoService.crearAviso(
                {
                    incluyeAfiliacionClub: incluyeClub,
                    atletasIds: selectedIds,
                    montoInformado: parsedMonto,
                    medioPago,
                    referencia: referencia.trim(),
                    notas: notas.trim() || null,
                },
                comprobanteFile
            );
            notify.success(
                'Aviso de pago enviado. Se notificó por mensaje a la federación para corroborar y actualizar los estados.'
            );
            setSelectedIds([]);
            setIncluyeClub(false);
            setMonto('');
            setMontoManual(false);
            setReferencia('');
            setNotas('');
            clearComprobante();
            await loadAll();
            notifyUnreadMessagesChanged();
            setActiveTab('historial');
        } catch (err) {
            notify.error(err.message || 'No se pudo enviar el aviso de pago.');
        } finally {
            setSubmitting(false);
        }
    };

    const avisosPendientesCount = avisos.filter((a) => Number(a.estado ?? 0) === 0).length;
    const bancoNombre = pick(federacion, 'bancoNombre', 'BancoNombre');
    const tipoCuenta = pick(federacion, 'tipoCuenta', 'TipoCuenta');
    const numeroCuenta = pick(federacion, 'numeroCuenta', 'NumeroCuenta');
    const titularCuenta = pick(federacion, 'titularCuenta', 'TitularCuenta');
    const emailCobro = pick(federacion, 'emailCobro', 'EmailCobro');
    const hasBankData = Boolean(bancoNombre || numeroCuenta || titularCuenta || emailCobro);

    return (
        <div className="page-container club-pagos-page">
            <PageHeader
                title="Pagos y Avisos"
                subtitle="Consultá tus atletas adeudados, las tarifas de la federación e informá tus pagos individuales, grupales o totales."
                icon={DollarSign}
                backTo="/club"
                backLabel="Dashboard"
                actions={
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
                }
            />

            {/* Tarifas y Datos Bancarios de la Federación */}
            <div className="club-pagos-info-grid">
                <Card className="club-pagos-info-card">
                    <div className="club-pagos-info-head">
                        <DollarSign size={18} />
                        <h3>Tarifas de la Federación</h3>
                    </div>
                    <div className="club-pagos-tarifas">
                        <div className="club-pagos-tarifa-item">
                            <span>Tarifa x atleta</span>
                            <strong>{tarifaAtleta > 0 ? formatMonto(tarifaAtleta) : 'A confirmar'}</strong>
                        </div>
                        <div className="club-pagos-tarifa-item">
                            <span>Afiliación club</span>
                            <strong>{tarifaClub > 0 ? formatMonto(tarifaClub) : 'A confirmar'}</strong>
                        </div>
                    </div>
                    <div className={`club-pagos-club-status ${clubAlDia ? 'ok' : 'pending'}`}>
                        {clubAlDia ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                        <span>
                            Afiliación del club:{' '}
                            <strong>{clubAlDia ? 'Al día' : 'Pendiente de pago'}</strong>
                            {pick(club, 'fechaVencimientoAfiliacion', 'FechaVencimientoAfiliacion') &&
                                ` · ${clubAlDia ? 'vence' : 'venció'} ${formatDia(pick(club, 'fechaVencimientoAfiliacion', 'FechaVencimientoAfiliacion'))}`}
                            {clubTieneAvisoPendiente && ' (Aviso en revisión)'}
                        </span>
                    </div>
                </Card>

                <Card className="club-pagos-info-card">
                    <div className="club-pagos-info-head">
                        <CreditCard size={18} />
                        <h3>Datos bancarios de {federacion?.nombre || 'la Federación'}</h3>
                    </div>
                    {hasBankData ? (
                        <div className="club-pagos-bank-rows">
                            {bancoNombre && (
                                <div>
                                    <span>Banco</span>
                                    <strong>{bancoNombre}{tipoCuenta ? ` · ${tipoCuenta}` : ''}</strong>
                                </div>
                            )}
                            {numeroCuenta && (
                                <div className="club-pagos-cbu-row">
                                    <div>
                                        <span>Nº cuenta / CBU</span>
                                        <strong>{numeroCuenta}</strong>
                                    </div>
                                    <button
                                        type="button"
                                        className="club-pagos-copy-btn"
                                        onClick={handleCopyCbu}
                                        title="Copiar CBU / Cuenta"
                                    >
                                        {copiedCbu ? <Check size={14} /> : <Copy size={14} />}
                                        {copiedCbu ? 'Copiado' : 'Copiar'}
                                    </button>
                                </div>
                            )}
                            {titularCuenta && (
                                <div>
                                    <span>Titular</span>
                                    <strong>{titularCuenta}</strong>
                                </div>
                            )}
                            {emailCobro && (
                                <div>
                                    <span>Email de cobro</span>
                                    <strong>{emailCobro}</strong>
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="club-pagos-muted">
                            La federación todavía no cargó sus datos bancarios en el sistema. Consultá directamente por Mensajes.
                        </p>
                    )}
                </Card>
            </div>

            {/* Tabs */}
            <div className="club-pagos-tabs" role="tablist">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'informar'}
                    className={`club-pagos-tab ${activeTab === 'informar' ? 'active' : ''}`}
                    onClick={() => setActiveTab('informar')}
                >
                    <Send size={16} /> Informar pago
                    {atletasAdeudados.length > 0 && (
                        <span className="club-pagos-tab-badge">{atletasAdeudados.length}</span>
                    )}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'historial'}
                    className={`club-pagos-tab ${activeTab === 'historial' ? 'active' : ''}`}
                    onClick={() => setActiveTab('historial')}
                >
                    <History size={16} /> Mis avisos enviados
                    {avisosPendientesCount > 0 && (
                        <span className="club-pagos-tab-badge club-pagos-tab-badge-warn">
                            {avisosPendientesCount}
                        </span>
                    )}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'eventos'}
                    className={`club-pagos-tab ${activeTab === 'eventos' ? 'active' : ''}`}
                    onClick={() => setActiveTab('eventos')}
                >
                    <CreditCard size={16} /> Eventos
                </button>
            </div>

            {loading ? (
                <Card>
                    <p className="club-pagos-empty">Cargando información de pagos...</p>
                </Card>
            ) : activeTab === 'eventos' ? (
                <Card>
                    <PagosEventosAutonomo />
                </Card>
            ) : activeTab === 'informar' ? (
                <div className="club-pagos-workspace">
                    {/* Columna izquierda: selección de conceptos */}
                    <Card className="club-pagos-selection-card">
                        <div className="club-pagos-section-head">
                            <div>
                                <h2>1. Seleccioná qué estás abonando</h2>
                                <p>Podés elegir un atleta individual, un grupo o el total adeudado, y sumar la afiliación del club.</p>
                            </div>
                        </div>

                        {/* Checkbox afiliación club */}
                        <label className={`club-pagos-club-check ${incluyeClub ? 'checked' : ''}`}>
                            <input
                                type="checkbox"
                                checked={incluyeClub}
                                onChange={(e) => setIncluyeClub(e.target.checked)}
                            />
                            <div className="club-pagos-club-check-body">
                                <div className="club-pagos-club-check-title">
                                    <Building2 size={16} />
                                    <strong>Incluir afiliación anual del club</strong>
                                    {clubAlDia && <span className="club-pill-ok">Al día</span>}
                                    {clubTieneAvisoPendiente && <span className="club-pill-warn">Aviso pendiente</span>}
                                </div>
                                <small>
                                    {tarifaClub > 0
                                        ? `Tarifa configurada: ${formatMonto(tarifaClub)}`
                                        : 'Incluí este ítem si el comprobante también cubre la cuota anual del club.'}
                                </small>
                            </div>
                        </label>

                        {/* Toolbar atletas adeudados */}
                        <div className="club-pagos-atletas-header">
                            <div className="club-pagos-atletas-title">
                                <Users size={17} />
                                <h3>Atletas adeudados ({atletasAdeudados.length})</h3>
                                {selectedIds.length > 0 && (
                                    <span className="club-pill-selected">
                                        {selectedIds.length} seleccionado{selectedIds.length === 1 ? '' : 's'}
                                    </span>
                                )}
                            </div>
                            <div className="club-pagos-bulk-btns">
                                {atletasAdeudados.length > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={allAdeudadosSelected ? 'primary' : 'secondary'}
                                        icon={allAdeudadosSelected ? CheckSquare : Square}
                                        onClick={allAdeudadosSelected ? clearSelection : selectAllAdeudados}
                                    >
                                        {allAdeudadosSelected ? 'Quitar todos' : `Seleccionar total (${atletasAdeudados.length})`}
                                    </Button>
                                )}
                                {searchTerm.trim() && filteredAdeudados.length > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        onClick={selectAllVisible}
                                    >
                                        Sumar filtrados ({filteredAdeudados.length})
                                    </Button>
                                )}
                            </div>
                        </div>

                        {atletasAdeudados.length > 0 && (
                            <div className="club-pagos-search">
                                <Search size={16} />
                                <input
                                    type="text"
                                    placeholder="Buscar atleta por nombre, DNI o categoría..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        )}

                        {atletasAdeudados.length === 0 ? (
                            <div className="club-pagos-all-clear">
                                <CheckCircle2 size={28} />
                                <strong>¡Todos tus atletas están al día!</strong>
                                <span>No tenés atletas con cuota pendiente en este momento.</span>
                            </div>
                        ) : filteredAdeudados.length === 0 ? (
                            <p className="club-pagos-empty">No hay atletas adeudados que coincidan con la búsqueda.</p>
                        ) : (
                            <div className="club-pagos-atletas-list">
                                {filteredAdeudados.map((atleta) => {
                                    const checked = selectedIds.includes(atleta.participanteId);
                                    const yaEnAviso = pendingAtletaIds.has(atleta.participanteId);
                                    return (
                                        <label
                                            key={atleta.participanteId}
                                            className={`club-pagos-atleta-row ${checked ? 'selected' : ''}`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleAtleta(atleta.participanteId)}
                                            />
                                            <div className="club-pagos-atleta-info">
                                                <strong>{atleta.nombrePersona}</strong>
                                                <span>
                                                    DNI {atleta.documento} · {atleta.categoria}
                                                </span>
                                            </div>
                                            <div className="club-pagos-atleta-badges">
                                                {yaEnAviso && (
                                                    <span className="club-pill-warn" title="Ya incluido en un aviso pendiente">
                                                        En revisión
                                                    </span>
                                                )}
                                                <span className={`badge badge-sm badge-${getEstadoPagoColor(atleta.estadoPago)}`}>
                                                    {getEstadoPagoLabel(atleta.estadoPago)}
                                                </span>
                                                {tarifaAtleta > 0 && (
                                                    <span className="club-pagos-row-price">
                                                        {formatMonto(tarifaAtleta)}
                                                    </span>
                                                )}
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </Card>

                    {/* Columna derecha: formulario de aviso */}
                    <Card className="club-pagos-form-card">
                        <h2>2. Detalle del pago realizado</h2>

                        <div className="club-pagos-summary">
                            <div className="club-pagos-summary-row">
                                <span>Atletas seleccionados</span>
                                <strong>
                                    {selectedIds.length}
                                    {tarifaAtleta > 0 ? ` × ${formatMonto(tarifaAtleta)}` : ''}
                                </strong>
                            </div>
                            {incluyeClub && (
                                <div className="club-pagos-summary-row">
                                    <span>Afiliación anual del club</span>
                                    <strong>{tarifaClub > 0 ? formatMonto(tarifaClub) : 'Incluida'}</strong>
                                </div>
                            )}
                            {montoSugerido > 0 && (
                                <div className="club-pagos-summary-total">
                                    <span>Total según tarifas</span>
                                    <strong>{formatMonto(montoSugerido)}</strong>
                                </div>
                            )}
                        </div>

                        <form className="club-pagos-form" onSubmit={handleEnviarAviso}>
                            <label className="club-pagos-field">
                                <span>Monto abonado ($)</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="form-input"
                                    placeholder="0.00"
                                    value={monto}
                                    onChange={(e) => {
                                        setMonto(e.target.value);
                                        setMontoManual(true);
                                    }}
                                    required
                                />
                                {montoManual && montoSugerido > 0 && Number(monto) !== montoSugerido && (
                                    <button
                                        type="button"
                                        className="club-pagos-reset-amount"
                                        onClick={() => {
                                            setMonto(String(montoSugerido));
                                            setMontoManual(false);
                                        }}
                                    >
                                        Usar total sugerido ({formatMonto(montoSugerido)})
                                    </button>
                                )}
                            </label>

                            <label className="club-pagos-field">
                                <span>Medio de pago</span>
                                <select
                                    className="form-input"
                                    value={medioPago}
                                    onChange={(e) => setMedioPago(e.target.value)}
                                    required
                                >
                                    {MEDIOS_PAGO.map((m) => (
                                        <option key={m} value={m}>
                                            {m}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="club-pagos-field">
                                <span>Nro. de comprobante / Referencia</span>
                                <input
                                    type="text"
                                    className="form-input"
                                    placeholder="Ej. TRANSF-0045821, MP-98231..."
                                    value={referencia}
                                    onChange={(e) => setReferencia(e.target.value)}
                                    required
                                />
                            </label>

                            <div className="club-pagos-field">
                                <span>Comprobante de pago (opcional — imagen o PDF, máx. 6 MB)</span>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleSelectComprobante(file);
                                    }}
                                />
                                {!comprobanteFile ? (
                                    <button
                                        type="button"
                                        className={`club-pagos-dropzone ${dragOver ? 'drag-over' : ''}`}
                                        onClick={() => fileInputRef.current?.click()}
                                        onDragOver={(e) => {
                                            e.preventDefault();
                                            setDragOver(true);
                                        }}
                                        onDragLeave={() => setDragOver(false)}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            setDragOver(false);
                                            const file = e.dataTransfer.files?.[0];
                                            if (file) handleSelectComprobante(file);
                                        }}
                                    >
                                        <Upload size={20} />
                                        <strong>Subir imagen o PDF del comprobante</strong>
                                        <small>Hacé clic o arrastrá el archivo acá (JPG, PNG, WEBP o PDF)</small>
                                    </button>
                                ) : (
                                    <div className="club-pagos-file-preview">
                                        {comprobantePreviewUrl ? (
                                            <img
                                                src={comprobantePreviewUrl}
                                                alt="Vista previa del comprobante"
                                                className="club-pagos-file-thumb"
                                            />
                                        ) : (
                                            <div className="club-pagos-file-pdf-icon">
                                                <FileText size={22} />
                                            </div>
                                        )}
                                        <div className="club-pagos-file-meta">
                                            <strong title={comprobanteFile.name}>{comprobanteFile.name}</strong>
                                            <small>{formatFileSize(comprobanteFile.size)}</small>
                                        </div>
                                        <button
                                            type="button"
                                            className="club-pagos-file-remove"
                                            onClick={clearComprobante}
                                            title="Quitar archivo"
                                        >
                                            <X size={15} />
                                        </button>
                                    </div>
                                )}
                            </div>

                            <label className="club-pagos-field">
                                <span>Detalle / Notas (opcional)</span>
                                <textarea
                                    className="form-input"
                                    rows={3}
                                    placeholder="Ej. Transferido desde cuenta del club el día de hoy..."
                                    value={notas}
                                    onChange={(e) => setNotas(e.target.value)}
                                />
                            </label>

                            <p className="club-pagos-hint">
                                Al enviar, se manda automáticamente un mensaje a la federación con el listado de atletas seleccionados y los datos del pago para que puedan corroborarlo y actualizar los estados.
                            </p>

                            <Button
                                type="submit"
                                variant="primary"
                                icon={Send}
                                isLoading={submitting}
                                disabled={submitting || (!incluyeClub && selectedIds.length === 0)}
                                style={{ width: '100%' }}
                            >
                                Enviar aviso de pago a la Federación
                            </Button>
                        </form>
                    </Card>
                </div>
            ) : (
                <Card className="club-pagos-history-card">
                    {avisos.length === 0 ? (
                        <p className="club-pagos-empty">
                            Todavía no enviaste ningún aviso de pago a la federación.
                        </p>
                    ) : (
                        <div className="club-pagos-avisos-list">
                            {avisos.map((aviso) => {
                                const estado = Number(aviso.estado ?? 0);
                                const atletasAviso = Array.isArray(aviso.atletas) ? aviso.atletas : [];
                                return (
                                    <div key={aviso.id} className={`club-aviso-item estado-${estado}`}>
                                        <div className="club-aviso-head">
                                            <div>
                                                <div className="club-aviso-title">
                                                    <strong>Aviso #{aviso.id}</strong>
                                                    <span className={`club-aviso-badge estado-${estado}`}>
                                                        {estado === 1 ? (
                                                            <><CheckCircle2 size={13} /> Aprobado</>
                                                        ) : estado === 2 ? (
                                                            <><AlertCircle size={13} /> Rechazado</>
                                                        ) : (
                                                            <><Clock size={13} /> Pendiente de verificación</>
                                                        )}
                                                    </span>
                                                </div>
                                                <small>{formatFecha(aviso.fechaEnvio)}</small>
                                            </div>
                                            <strong className="club-aviso-monto">
                                                {formatMonto(aviso.montoInformado)}
                                            </strong>
                                        </div>

                                        <div className="club-aviso-meta">
                                            <span><strong>Medio:</strong> {aviso.medioPago}</span>
                                            <span><strong>Comprobante:</strong> {aviso.referencia}</span>
                                            {aviso.incluyeAfiliacionClub && (
                                                <span className="club-pill-selected">Incluye afiliación club</span>
                                            )}
                                        </div>

                                        {atletasAviso.length > 0 && (
                                            <div className="club-aviso-atletas">
                                                <span>Atletas ({atletasAviso.length}):</span>
                                                <div className="club-aviso-chips">
                                                    {atletasAviso.map((a) => (
                                                        <span key={a.participanteId} className="club-aviso-chip">
                                                            {a.nombreCompleto}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {aviso.notas && (
                                            <p className="club-aviso-note">{aviso.notas}</p>
                                        )}

                                        {aviso.comprobanteUrl && (
                                            <div className="club-aviso-attachment">
                                                <button
                                                    type="button"
                                                    className="club-aviso-view-btn"
                                                    onClick={() =>
                                                        setViewerComprobante({
                                                            url: aviso.comprobanteUrl,
                                                            nombre: aviso.comprobanteNombre || `Comprobante aviso #${aviso.id}`,
                                                            contentType: aviso.comprobanteContentType,
                                                        })
                                                    }
                                                >
                                                    {isPdfAttachment(
                                                        aviso.comprobanteUrl,
                                                        aviso.comprobanteContentType,
                                                        aviso.comprobanteNombre
                                                    ) ? (
                                                        <FileText size={15} />
                                                    ) : (
                                                        <ImageIcon size={15} />
                                                    )}
                                                    <Eye size={14} />
                                                    <span>Ver comprobante adjunto</span>
                                                </button>
                                            </div>
                                        )}

                                        {estado === 2 && aviso.motivoRechazo && (
                                            <p className="club-aviso-reject">
                                                <strong>Motivo de la federación:</strong> {aviso.motivoRechazo}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </Card>
            )}

            <Modal
                isOpen={Boolean(viewerComprobante)}
                onClose={() => setViewerComprobante(null)}
                title={viewerComprobante?.nombre || 'Comprobante de pago'}
                size="large"
                footer={
                    viewerComprobante ? (
                        <div className="club-pagos-viewer-footer">
                            <a
                                href={viewerComprobante.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="club-pagos-open-link"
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
                    <div className="club-pagos-viewer-body">
                        {isPdfAttachment(
                            viewerComprobante.url,
                            viewerComprobante.contentType,
                            viewerComprobante.nombre
                        ) ? (
                            <iframe
                                src={viewerComprobante.url}
                                title={viewerComprobante.nombre}
                                className="club-pagos-viewer-pdf"
                            />
                        ) : (
                            <img
                                src={viewerComprobante.url}
                                alt={viewerComprobante.nombre}
                                className="club-pagos-viewer-img"
                            />
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default ClubPagos;
