import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../../services/api';
import Button from '../../../components/common/Button';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import Modal from '../../../components/common/Modal';
import { Award, ChevronRight, User, Plus, AlertTriangle, Users, X, RotateCcw } from 'lucide-react';
import { CATEGORIA_MAP, normalizeCategoriaId } from '../../../utils/enums';
import { withFederationScope, getClubId } from '../../../utils/apiHelpers';
import { buildAtletaUpdatePayload } from '../../../utils/atletaUtils';
import PageHeader from '../../../components/common/PageHeader';
import notify from '../../../services/notify';
import './EntrenadorSeleccion.css';

const getHiddenStorageKey = (fedId) => `sigdef_hidden_seleccion_cats_${fedId || 'default'}`;

const loadHiddenCategories = (fedId) => {
    try {
        const raw = localStorage.getItem(getHiddenStorageKey(fedId));
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map((n) => Number(n)).filter(Number.isFinite) : [];
    } catch {
        return [];
    }
};

const saveHiddenCategories = (fedId, ids) => {
    try {
        localStorage.setItem(getHiddenStorageKey(fedId), JSON.stringify(ids));
    } catch {
        // Ignorar errores de almacenamiento
    }
};

const EntrenadorSeleccionList = () => {
    const { fedId } = useParams();
    const isSuperAdminView = Boolean(fedId);
    const backTo = isSuperAdminView ? `/superadmin/federacion/${fedId}` : '/dashboard';
    const [stats, setStats] = useState([]);
    const [loading, setLoading] = useState(true);
    const [hiddenCategories, setHiddenCategories] = useState(() => loadHiddenCategories(fedId));
    const [categoryToDelete, setCategoryToDelete] = useState(null);
    const [deletingCategory, setDeletingCategory] = useState(false);
    const [showRestoreModal, setShowRestoreModal] = useState(false);
    const navigate = useNavigate();

    const baseEntrenadores = isSuperAdminView
        ? `/superadmin/federacion/${fedId}/entrenadores`
        : '/dashboard/entrenadores';
    const baseSelecciones = isSuperAdminView
        ? `/superadmin/federacion/${fedId}/selecciones`
        : '/dashboard/selecciones';

    useEffect(() => {
        setHiddenCategories(loadHiddenCategories(fedId));
        fetchData();
    }, [fedId]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const coachesPromise = api
                .get(withFederationScope('/Entrenador/seleccion', fedId))
                .catch(() => []);
            const athletesPromise = api.get(withFederationScope('/Atleta', fedId)).catch(() => []);

            const buildStats = (coachesData, athletesData) => {
                const selectionAthletes = (athletesData || []).filter(
                    (a) => !!(a.perteneceSeleccion ?? a.PerteneceSeleccion)
                );

                return Object.keys(CATEGORIA_MAP).map((key) => {
                    const categoryId = parseInt(key, 10);
                    const categoryLabel = CATEGORIA_MAP[key];

                    const coaches = (coachesData || []).filter(
                        (c) =>
                            normalizeCategoriaId(c.categoriaSeleccion ?? c.CategoriaSeleccion) ===
                            categoryId
                    );
                    const coachNames = coaches.map(
                        (c) =>
                            c.nombrePersona ||
                            c.NombrePersona ||
                            `${c.nombre || c.Nombre || ''} ${c.apellido || c.Apellido || ''}`.trim() ||
                            'Entrenador'
                    );

                    const athletes = selectionAthletes.filter((a) => {
                        const cat = a.categoria ?? a.Categoria;
                        return normalizeCategoriaId(cat) === categoryId;
                    });

                    return {
                        id: categoryId,
                        label: categoryLabel,
                        coaches,
                        athletes,
                        coachNames,
                        athleteCount: athletes.length,
                        hasTrainer: coachNames.length > 0,
                    };
                });
            };

            const coachesData = await coachesPromise;
            setStats(buildStats(coachesData, []));
            setLoading(false);

            const athletesData = await athletesPromise;
            setStats(buildStats(coachesData, athletesData));
        } catch (error) {
            console.error('Error loading selection dashboard:', error);
            setLoading(false);
        }
    };

    const visibleStats = useMemo(
        () => stats.filter((s) => !hiddenCategories.includes(s.id)),
        [stats, hiddenCategories]
    );

    const hiddenStatsList = useMemo(
        () => stats.filter((s) => hiddenCategories.includes(s.id)),
        [stats, hiddenCategories]
    );

    const summary = useMemo(() => {
        const totalAtletas = visibleStats.reduce((acc, s) => acc + (s.athleteCount || 0), 0);
        const conStaff = visibleStats.filter((s) => s.hasTrainer).length;
        const sinStaff = visibleStats.length - conStaff;
        return { totalAtletas, conStaff, sinStaff, categorias: visibleStats.length };
    }, [visibleStats]);

    const handleConfirmDeleteCategory = async () => {
        if (!categoryToDelete || deletingCategory) return;
        setDeletingCategory(true);
        const target = categoryToDelete;

        try {
            let failedAthletes = 0;
            let failedCoaches = 0;

            // 1. Quitar todos los atletas de esta categoría de la Selección Nacional
            for (const athlete of target.athletes || []) {
                const athleteId =
                    athlete.participanteId ??
                    athlete.ParticipanteId ??
                    athlete.idPersona ??
                    athlete.IdPersona;
                if (!athleteId) continue;
                try {
                    const fresh = await api.get(`/Atleta/${athleteId}`).catch(() => null);
                    const payload = buildAtletaUpdatePayload(fresh || athlete, {
                        perteneceSeleccion: false,
                    });
                    await api.put(`/Atleta/${athleteId}`, payload);
                } catch (err) {
                    console.error(`Error quitando atleta ${athleteId} de selección:`, err);
                    failedAthletes++;
                }
            }

            // 2. Quitar todos los entrenadores de esta categoría de la Selección Nacional
            for (const coach of target.coaches || []) {
                const coachId =
                    coach.participanteId ??
                    coach.ParticipanteId ??
                    coach.idPersona ??
                    coach.IdPersona;
                if (!coachId) continue;
                try {
                    await api.put(`/Entrenador/${coachId}`, {
                        participanteId: coachId,
                        ParticipanteId: coachId,
                        idPersona: coachId,
                        idClub: getClubId(coach),
                        licencia: coach.licencia ?? coach.Licencia ?? '',
                        perteneceSeleccion: false,
                        categoriaSeleccion: '0',
                        becadoEnard: !!(coach.becadoEnard ?? coach.BecadoEnard),
                        becadoSdn: !!(coach.becadoSdn ?? coach.BecadoSdn),
                        montoBeca: coach.montoBeca ?? coach.MontoBeca ?? 0,
                        presentoAptoMedico: !!(coach.presentoAptoMedico ?? coach.PresentoAptoMedico),
                    });
                } catch (err) {
                    console.error(`Error quitando entrenador ${coachId} de selección:`, err);
                    failedCoaches++;
                }
            }

            // 3. Ocultar el bloque de categoría y actualizar la lista
            const nextHidden = Array.from(new Set([...hiddenCategories, target.id]));
            setHiddenCategories(nextHidden);
            saveHiddenCategories(fedId, nextHidden);
            setCategoryToDelete(null);

            if (failedAthletes > 0 || failedCoaches > 0) {
                notify.warning(
                    `Bloque "${target.label}" eliminado con algunos errores (${failedAthletes} atleta(s) y ${failedCoaches} entrenador(es) no se pudieron actualizar).`
                );
            } else {
                const removedParts = [];
                if (target.athleteCount > 0) {
                    removedParts.push(`${target.athleteCount} atleta${target.athleteCount === 1 ? '' : 's'}`);
                }
                if (target.coachNames.length > 0) {
                    removedParts.push(`${target.coachNames.length} entrenador${target.coachNames.length === 1 ? '' : 'es'}`);
                }
                notify.success(
                    removedParts.length > 0
                        ? `Bloque "${target.label}" eliminado (se desvincularon ${removedParts.join(' y ')} de la selección).`
                        : `Bloque "${target.label}" eliminado.`
                );
            }

            await fetchData();
        } catch (err) {
            console.error('Error eliminando bloque de selección:', err);
            notify.error('No se pudo eliminar el bloque de categoría.');
        } finally {
            setDeletingCategory(false);
        }
    };

    const handleRestoreCategory = (categoryId) => {
        const nextHidden = hiddenCategories.filter((id) => id !== categoryId);
        setHiddenCategories(nextHidden);
        saveHiddenCategories(fedId, nextHidden);
        if (nextHidden.length === 0) {
            setShowRestoreModal(false);
        }
    };

    const handleRestoreAll = () => {
        setHiddenCategories([]);
        saveHiddenCategories(fedId, []);
        setShowRestoreModal(false);
        notify.success('Se restauraron todas las categorías.');
    };

    const renderCoachSection = (names) => {
        if (!names || names.length === 0) {
            return (
                <span className="sel-chip sel-chip-warn">
                    <AlertTriangle size={12} />
                    Sin staff
                </span>
            );
        }

        const maxDisplay = 2;
        const displayed = names.slice(0, maxDisplay);
        const remaining = names.length - maxDisplay;

        return (
            <div className="sel-coach-inline">
                {displayed.map((name, i) => (
                    <span key={i} className="sel-chip sel-chip-ok" title={name}>
                        <User size={11} />
                        <span className="sel-chip-text">{name}</span>
                    </span>
                ))}
                {remaining > 0 && (
                    <span className="sel-chip sel-chip-muted">+{remaining}</span>
                )}
            </div>
        );
    };

    const deleteConfirmMessage = useMemo(() => {
        if (!categoryToDelete) return '';
        const { label, athleteCount, coachNames } = categoryToDelete;
        const coachCount = coachNames?.length || 0;
        if (athleteCount === 0 && coachCount === 0) {
            return `¿Seguro que deseas eliminar el bloque "${label}" de Selección Nacional? Podrás restaurarlo más adelante si lo necesitás.`;
        }
        const parts = [];
        if (athleteCount > 0) parts.push(`${athleteCount} atleta${athleteCount === 1 ? '' : 's'}`);
        if (coachCount > 0) parts.push(`${coachCount} entrenador${coachCount === 1 ? '' : 'es'}`);
        return `¿Seguro que deseas eliminar por completo el bloque "${label}"? Se quitarán ${parts.join(' y ')} de la Selección Nacional (seguirán existiendo en sus clubes/padrón) y se eliminará este bloque de la vista.`;
    }, [categoryToDelete]);

    return (
        <div className="sel-page fade-in">
            <PageHeader
                title="Selección Nacional"
                subtitle="Categorías, cuerpo técnico y planteles"
                icon={Award}
                backTo={backTo}
                backLabel={isSuperAdminView ? 'Federación' : 'Dashboard'}
                actions={(
                    <div className="sel-header-actions">
                        {hiddenCategories.length > 0 && (
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={RotateCcw}
                                onClick={() => setShowRestoreModal(true)}
                            >
                                Restaurar ({hiddenCategories.length})
                            </Button>
                        )}
                        <Button
                            variant="primary"
                            size="sm"
                            icon={Plus}
                            onClick={() => navigate(`${baseEntrenadores}/nuevo`)}
                        >
                            Crear entrenador
                        </Button>
                    </div>
                )}
            />

            {!loading && (
                <div className="sel-kpi-row">
                    <div className="sel-kpi">
                        <span className="sel-kpi-label">Categorías</span>
                        <span className="sel-kpi-value">{summary.categorias}</span>
                    </div>
                    <div className="sel-kpi">
                        <span className="sel-kpi-label">Atletas</span>
                        <span className="sel-kpi-value">{summary.totalAtletas}</span>
                    </div>
                    <div className="sel-kpi">
                        <span className="sel-kpi-label">Con staff</span>
                        <span className="sel-kpi-value sel-kpi-ok">{summary.conStaff}</span>
                    </div>
                    <div className="sel-kpi">
                        <span className="sel-kpi-label">Sin staff</span>
                        <span className="sel-kpi-value sel-kpi-warn">{summary.sinStaff}</span>
                    </div>
                </div>
            )}

            {loading ? (
                <div className="sel-loading">
                    <div className="spinner" />
                </div>
            ) : visibleStats.length === 0 ? (
                <div className="sel-empty-state">
                    <p>No hay bloques de categoría visibles.</p>
                    {hiddenCategories.length > 0 && (
                        <Button variant="primary" size="sm" icon={RotateCcw} onClick={handleRestoreAll}>
                            Restaurar todas las categorías
                        </Button>
                    )}
                </div>
            ) : (
                <div className="sel-cat-grid">
                    {visibleStats.map((stat) => (
                        <div
                            role="button"
                            tabIndex={0}
                            key={stat.id}
                            className={`sel-cat-card${stat.hasTrainer ? '' : ' is-empty-staff'}`}
                            onClick={() => navigate(`${baseSelecciones}/categoria/${stat.id}`)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    navigate(`${baseSelecciones}/categoria/${stat.id}`);
                                }
                            }}
                        >
                            <div className="sel-cat-top">
                                <div className="sel-cat-icon" aria-hidden>
                                    <Award size={16} />
                                </div>
                                <div className="sel-cat-title-wrap">
                                    <h3 className="sel-cat-title">{stat.label}</h3>
                                    <span className="sel-cat-meta">
                                        <Users size={12} />
                                        {stat.athleteCount} atleta{stat.athleteCount === 1 ? '' : 's'}
                                    </span>
                                </div>
                                <div className="sel-cat-actions">
                                    <button
                                        type="button"
                                        className="sel-cat-delete-btn"
                                        title={`Eliminar bloque ${stat.label}`}
                                        aria-label={`Eliminar bloque ${stat.label}`}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setCategoryToDelete(stat);
                                        }}
                                    >
                                        <X size={14} />
                                    </button>
                                    <span className="sel-cat-go" aria-hidden>
                                        <ChevronRight size={16} />
                                    </span>
                                </div>
                            </div>
                            <div className="sel-cat-staff">
                                <span className="sel-staff-label">Cuerpo técnico</span>
                                {renderCoachSection(stat.coachNames)}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <ConfirmationModal
                isOpen={Boolean(categoryToDelete)}
                onClose={() => !deletingCategory && setCategoryToDelete(null)}
                onConfirm={handleConfirmDeleteCategory}
                title={`Eliminar bloque ${categoryToDelete?.label || ''}`}
                message={deleteConfirmMessage}
                type="danger"
                confirmText={deletingCategory ? 'Eliminando...' : 'Eliminar bloque'}
                cancelText="Cancelar"
                isLoading={deletingCategory}
            />

            <Modal
                isOpen={showRestoreModal}
                onClose={() => setShowRestoreModal(false)}
                title="Categorías eliminadas"
                footer={(
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '0.75rem' }}>
                        <Button variant="secondary" onClick={() => setShowRestoreModal(false)}>
                            Cerrar
                        </Button>
                        <Button variant="primary" icon={RotateCcw} onClick={handleRestoreAll}>
                            Restaurar todas
                        </Button>
                    </div>
                )}
            >
                <div className="sel-restore-list">
                    {hiddenStatsList.map((stat) => (
                        <div key={stat.id} className="sel-restore-item">
                            <span>{stat.label}</span>
                            <Button
                                size="sm"
                                variant="secondary"
                                icon={RotateCcw}
                                onClick={() => handleRestoreCategory(stat.id)}
                            >
                                Restaurar
                            </Button>
                        </div>
                    ))}
                </div>
            </Modal>
        </div>
    );
};

export default EntrenadorSeleccionList;
