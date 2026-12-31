import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../services/api';
import Card from '../../components/common/Card';
import AtletasCupoBar from '../../components/common/AtletasCupoBar';
import {
    ArrowLeft, Users, Shield, DollarSign, Award, Trophy, Briefcase,
    UserCheck, Eye, AlertCircle, AlertTriangle, ClipboardList, ArrowRightLeft,
    KeyRound, ClipboardCheck, ShieldCheck, Activity, UserPlus,
    ChevronLeft, ChevronRight,
} from 'lucide-react';
import { withFederationScope, pick } from '../../utils/apiHelpers';
import { fetchPlanes } from '../../services/saasService';
import { normalizePlan } from '../../utils/planHelpers';
import FichajeService from '../../services/fichajeService';
import { formatAuditFriendlyTitle } from '../../utils/auditDisplay';
import '../Dashboard.css';

const ACTIVITY_PAGE_SIZE = 5;

const formatFechaHora = (fecha) => {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
};

const formatFechaHoraCompact = (fecha) => {
    if (!fecha) return '—';
    const d = new Date(fecha);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const isSecurityEvent = (accion = '') => {
    const upper = accion.toUpperCase();
    return upper.includes('FAILED')
        || upper.includes('BLOCK')
        || upper.includes('LOCKED')
        || upper.includes('ERROR');
};

const isAuthEvent = (accion = '') => {
    const upper = accion.toUpperCase();
    return upper.includes('LOGIN') || upper.includes('LOGOUT') || upper.includes('AUTH');
};

const getRowIcon = (accion) => {
    if (isSecurityEvent(accion)) return AlertTriangle;
    if (isAuthEvent(accion)) return KeyRound;
    if (String(accion).toUpperCase().includes('CREATE')) return UserPlus;
    return Activity;
};

// Banner visual que recuerda que el SuperAdmin está viendo una federación específica
const SuperAdminContextBanner = ({ federacionNombre, onBack }) => (
    <div style={{
        background: 'linear-gradient(135deg, rgba(59,130,246,0.15) 0%, rgba(139,92,246,0.1) 100%)',
        border: '1px solid rgba(59,130,246,0.35)',
        borderRadius: '12px',
        padding: '0.85rem 1.25rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        marginBottom: '1.25rem',
    }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
                background: 'rgba(59,130,246,0.2)',
                borderRadius: '8px',
                padding: '0.4rem',
                color: '#60a5fa',
                display: 'inline-flex',
            }}>
                <Eye size={18} />
            </div>
            <div>
                <p style={{ margin: 0, fontSize: '0.78rem', color: '#93c5fd', fontWeight: '600', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    Modo Supervisión — SuperAdmin
                </p>
                <p style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {federacionNombre || 'Cargando...'}
                </p>
            </div>
        </div>
        <button
            type="button"
            onClick={onBack}
            style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: '8px',
                padding: '0.5rem 1rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: '600',
                transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.13)'; e.currentTarget.style.color = 'var(--text-primary)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
        >
            <ArrowLeft size={16} />
            Volver al Panel Global
        </button>
    </div>
);

const FederacionView = () => {
    const { fedId } = useParams();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [federacion, setFederacion] = useState(null);
    const [atletasActual, setAtletasActual] = useState(0);
    const [cupo, setCupo] = useState({ maxAtletas: -1, planNombre: '' });
    const [error, setError] = useState(null);

    const [actividad, setActividad] = useState([]);
    const [activityPage, setActivityPage] = useState(1);
    const [activityTotalCount, setActivityTotalCount] = useState(0);
    const [activityTotalPages, setActivityTotalPages] = useState(1);
    const [activityLoading, setActivityLoading] = useState(true);

    const basePath = `/superadmin/federacion/${fedId}`;

    const [stats, setStats] = useState([
        { label: 'Total Atletas', value: '...', icon: Users, color: 'var(--primary)', section: 'atletas' },
        { label: 'Clubes Registrados', value: '...', icon: Shield, color: 'var(--success)', section: 'clubes' },
        { label: 'Atletas con Deuda', value: '...', icon: DollarSign, color: 'var(--danger)', section: 'atletas?filter=deuda' },
        { label: 'Altas pendientes', value: '...', icon: ClipboardCheck, color: 'var(--warning)', section: 'solicitudes' },
        { label: 'Habilitados', value: '...', icon: ShieldCheck, color: '#0ea5e9', section: 'padron' },
        { label: 'Aptos por vencer', value: '...', icon: AlertTriangle, color: '#f59e0b', section: 'padron' },
    ]);

    useEffect(() => {
        setActivityPage(1);
    }, [fedId]);

    useEffect(() => {
        if (!fedId) return;
        let cancelled = false;

        const fetchData = async () => {
            setLoading(true);
            setError(null);
            try {
                // El backend ya filtra por IdFederacion al pasar ?idFederacion= (TenantProvider)
                const [fedData, atletasData, clubesData, resumen, planesData] = await Promise.all([
                    api.get(`/Federaciones/${fedId}`).catch(() => null),
                    api.get(withFederationScope('/Atleta', fedId)).catch(() => []),
                    api.get(withFederationScope('/Club', fedId)).catch(() => []),
                    FichajeService.getResumen(fedId).catch(() => null),
                    fetchPlanes().catch(() => []),
                ]);

                if (cancelled) return;

                setFederacion(fedData);

                const atletasArr = Array.isArray(atletasData) ? atletasData : [];
                const clubesArr = Array.isArray(clubesData) ? clubesData : [];

                const totalAtletas = atletasArr.length;
                const totalClubes = clubesArr.length;
                const atletasConDeuda = atletasArr.filter((a) => (a.estadoPago ?? a.EstadoPago) === 2).length;
                const pendientes = resumen?.pendientesFichaje ?? resumen?.PendientesFichaje ?? '—';
                const habilitados = resumen?.habilitados ?? resumen?.Habilitados ?? '—';
                const aptosPorVencer = resumen?.aptosPorVencer ?? resumen?.AptosPorVencer ?? '—';

                const planSaaSId = pick(fedData, 'planSaaSId', 'PlanSaaSId') ?? 1;
                const rawPlan = (Array.isArray(planesData) ? planesData : [])
                    .find((p) => Number(pick(p, 'id', 'Id')) === Number(planSaaSId));
                const plan = normalizePlan(rawPlan || { id: planSaaSId });

                setCupo({
                    maxAtletas: plan?.maxAtletas ?? -1,
                    planNombre: plan?.nombre || '',
                });
                setAtletasActual(totalAtletas);
                setStats([
                    { label: 'Total Atletas', value: totalAtletas, icon: Users, color: 'var(--primary)', section: 'atletas' },
                    { label: 'Clubes Registrados', value: totalClubes, icon: Shield, color: 'var(--success)', section: 'clubes' },
                    { label: 'Atletas con Deuda', value: atletasConDeuda, icon: DollarSign, color: 'var(--danger)', section: 'atletas?filter=deuda' },
                    { label: 'Altas pendientes', value: pendientes, icon: ClipboardCheck, color: 'var(--warning)', section: 'solicitudes' },
                    { label: 'Habilitados', value: habilitados, icon: ShieldCheck, color: '#0ea5e9', section: 'padron' },
                    { label: 'Aptos por vencer', value: aptosPorVencer, icon: AlertTriangle, color: '#f59e0b', section: 'padron' },
                ]);
            } catch (err) {
                if (cancelled) return;
                console.error('Error cargando datos de federación:', err);
                setError('No se pudo cargar la información de esta federación.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchData();
        return () => { cancelled = true; };
    }, [fedId]);

    useEffect(() => {
        if (!fedId) return;
        let cancelled = false;

        const fetchActividad = async () => {
            try {
                setActivityLoading(true);
                const data = await api.get(
                    withFederationScope(
                        `/Auditoria?pageNumber=${activityPage}&pageSize=${ACTIVITY_PAGE_SIZE}`,
                        fedId
                    )
                );
                if (cancelled) return;

                const list = Array.isArray(data)
                    ? data
                    : (Array.isArray(data?.items) ? data.items : []);
                const rows = list.map((log) => {
                    const accion = log.accion ?? log.Accion ?? 'Evento';
                    const detalle = log.detalle ?? log.Detalle ?? '';
                    return {
                        id: log.id ?? log.Id,
                        fecha: log.fecha ?? log.Fecha,
                        accion,
                        titulo: formatAuditFriendlyTitle(accion, detalle),
                        usuario: log.usuario ?? log.Usuario ?? 'Sistema',
                    };
                });

                const totalCount = Number(data?.totalCount ?? rows.length) || 0;
                const totalPages = Math.max(
                    1,
                    Number(data?.totalPages) || Math.ceil(totalCount / ACTIVITY_PAGE_SIZE) || 1
                );
                const serverPage = Number(data?.pageNumber) || activityPage;

                setActividad(rows);
                setActivityTotalCount(totalCount);
                setActivityTotalPages(totalPages);
                if (serverPage !== activityPage) setActivityPage(serverPage);
            } catch (err) {
                if (cancelled) return;
                console.error('Error cargando actividad de federación:', err);
                setActividad([]);
                setActivityTotalCount(0);
                setActivityTotalPages(1);
            } finally {
                if (!cancelled) setActivityLoading(false);
            }
        };

        fetchActividad();
        return () => { cancelled = true; };
    }, [fedId, activityPage]);

    const goTo = (section) => navigate(`${basePath}/${section}`);
    const goBack = () => navigate('/superadmin/federaciones');

    const navCards = [
        { label: 'Clubes', icon: Shield, section: 'clubes', color: '#3b82f6', description: 'Gestión de clubes y sedes' },
        { label: 'Atletas', icon: Users, section: 'atletas', color: '#10b981', description: 'Listado y registro de atletas' },
        { label: 'Solicitudes', icon: ClipboardCheck, section: 'solicitudes', color: '#f97316', description: 'Aprobar o rechazar altas de clubes' },
        { label: 'Padrón', icon: ShieldCheck, section: 'padron', color: '#0ea5e9', description: 'Atletas habilitados para la federación' },
        { label: 'Entrenadores', icon: Award, section: 'entrenadores', color: '#f59e0b', description: 'Técnicos de club y selección' },
        { label: 'Selecciones', icon: Trophy, section: 'selecciones', color: '#8b5cf6', description: 'Selecciones nacionales por categoría' },
        { label: 'Delegados', icon: Briefcase, section: 'delegados', color: '#ef4444', description: 'Representantes de clubes' },
        { label: 'Tutores', icon: UserCheck, section: 'tutores', color: '#ec4899', description: 'Tutoría de atletas menores' },
        { label: 'Pagos', icon: DollarSign, section: 'pagos', color: '#06b6d4', description: 'Control de cuotas y transacciones' },
        { label: 'Traspasos', icon: ArrowRightLeft, section: 'traspasos', color: '#a855f7', description: 'Solicitudes y aprobación de traspasos' },
        { label: 'Registro Inscripciones', icon: ClipboardList, section: 'registro-inscripciones', color: '#0ea5e9', description: 'Consulta de atletas inscriptos por prueba' },
        { label: 'Federación', icon: Shield, section: 'federacion', color: '#64748b', description: 'Información institucional' },
        { label: 'Logins & Usuarios', icon: KeyRound, section: 'usuarios', color: '#10b981', description: 'Credenciales, contraseñas y datos de acceso' },
    ];

    if (error) {
        return (
            <div className="dashboard-container dashboard-compact">
                <SuperAdminContextBanner federacionNombre={`Federación #${fedId}`} onBack={goBack} />
                <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--danger)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                    <AlertCircle size={40} />
                    <p style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{error}</p>
                    <button
                        type="button"
                        onClick={goBack}
                        style={{ padding: '0.5rem 1.5rem', borderRadius: '8px', background: 'var(--primary)', color: 'white', border: 'none', cursor: 'pointer' }}
                    >
                        ← Volver
                    </button>
                </div>
            </div>
        );
    }

    const fedNombre = federacion?.nombre || federacion?.razonSocial || (loading ? 'Cargando...' : `Federación #${fedId}`);
    const activityPageSafe = Math.min(activityPage, activityTotalPages);

    return (
        <div className="dashboard-container dashboard-compact">
            <SuperAdminContextBanner federacionNombre={fedNombre} onBack={goBack} />

            <header className="dash-header">
                <div className="dash-title-block">
                    <p className="dash-eyebrow">Dashboard</p>
                    <h1 className="text-gradient">{fedNombre}</h1>
                    <p className="dash-subtitle">
                        Administración general de la federación — modo supervisión SuperAdmin
                    </p>
                </div>
                <AtletasCupoBar
                    className="dash-cupo-bar"
                    actual={atletasActual}
                    maxAtletas={cupo.maxAtletas}
                    planNombre={cupo.planNombre}
                    fechaVencimiento={pick(federacion, 'fechaVencimientoPlan', 'FechaVencimientoPlan')}
                    loading={loading}
                />
            </header>

            <div className="stats-grid dash-stats">
                {stats.map((stat, index) => (
                    <button
                        key={index}
                        type="button"
                        className="dash-stat-card"
                        onClick={() => goTo(stat.section)}
                    >
                        <span className="dash-stat-icon" style={{ backgroundColor: `${stat.color}18`, color: stat.color }}>
                            <stat.icon size={20} />
                        </span>
                        <div className="dash-stat-info">
                            <strong className="dash-stat-value">{loading ? '…' : stat.value}</strong>
                            <span className="dash-stat-label">{stat.label}</span>
                        </div>
                    </button>
                ))}
            </div>

            <section className="dashboard-content dash-modules">
                <div className="dash-section-head">
                    <h2>Módulos</h2>
                    <span>Acceso rápido</span>
                </div>

                <div className="nav-cards-grid dash-modules-grid">
                    {navCards.map((card) => (
                        <button
                            key={card.section}
                            type="button"
                            className="dash-module-card"
                            onClick={() => goTo(card.section)}
                        >
                            <span className="dash-module-icon" style={{ backgroundColor: `${card.color}18`, color: card.color }}>
                                <card.icon size={18} />
                            </span>
                            <span className="dash-module-meta">
                                <strong>{card.label}</strong>
                                <small>{card.description}</small>
                            </span>
                        </button>
                    ))}
                </div>
            </section>

            <section className="dashboard-activity">
                <div className="section-header mb-4">
                    <h2 className="section-title">
                        <Activity size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                        Actividad reciente
                    </h2>
                    <p className="section-subtitle">
                        Resumen de lo que hicieron los usuarios (sin detalle técnico)
                    </p>
                </div>

                <Card className="activity-table-card">
                    {activityLoading ? (
                        <p className="activity-empty">Cargando actividad...</p>
                    ) : actividad.length === 0 ? (
                        <p className="activity-empty">Sin actividad registrada para esta federación.</p>
                    ) : (
                        <>
                            <div className="table-responsive activity-desktop">
                                <table className="data-table activity-table">
                                    <thead>
                                        <tr>
                                            <th>Fecha y hora</th>
                                            <th>Qué pasó</th>
                                            <th>Usuario</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {actividad.map((row) => {
                                            const Icon = getRowIcon(row.accion);
                                            const danger = isSecurityEvent(row.accion);
                                            return (
                                                <tr
                                                    key={row.id}
                                                    className={danger ? 'row-status-warning' : isAuthEvent(row.accion) ? 'row-status-success' : ''}
                                                >
                                                    <td className="activity-datetime">{formatFechaHora(row.fecha)}</td>
                                                    <td>
                                                        <span className={`activity-event ${danger ? 'danger' : ''}`}>
                                                            <Icon size={14} />
                                                            {row.titulo}
                                                        </span>
                                                    </td>
                                                    <td>{row.usuario}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <ul className="activity-mobile-list">
                                {actividad.map((row) => {
                                    const Icon = getRowIcon(row.accion);
                                    const danger = isSecurityEvent(row.accion);
                                    const tone = danger ? 'warning' : isAuthEvent(row.accion) ? 'success' : 'neutral';
                                    return (
                                        <li key={row.id} className={`activity-mobile-item tone-${tone}`}>
                                            <div className="activity-mobile-top">
                                                <span className={`activity-event ${danger ? 'danger' : ''}`}>
                                                    <Icon size={13} />
                                                    {row.titulo}
                                                </span>
                                                <time className="activity-datetime" dateTime={row.fecha}>
                                                    {formatFechaHoraCompact(row.fecha)}
                                                </time>
                                            </div>
                                            <div className="activity-mobile-meta">
                                                <span>{row.usuario || 'Sistema'}</span>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>

                            {activityTotalCount > ACTIVITY_PAGE_SIZE && (
                                <div className="activity-pagination">
                                    <button
                                        type="button"
                                        className="activity-page-btn"
                                        disabled={activityPageSafe <= 1 || activityLoading}
                                        onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                                        aria-label="Página anterior"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <span className="activity-page-info">
                                        Página {activityPageSafe} de {activityTotalPages}
                                        <span className="activity-page-total"> · {activityTotalCount} registros</span>
                                    </span>
                                    <button
                                        type="button"
                                        className="activity-page-btn"
                                        disabled={activityPageSafe >= activityTotalPages || activityLoading}
                                        onClick={() => setActivityPage((p) => Math.min(activityTotalPages, p + 1))}
                                        aria-label="Página siguiente"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </Card>
            </section>
        </div>
    );
};

export default FederacionView;
