import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../../services/api';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import FormField from '../../../components/forms/FormField';
import Pagination from '../../../components/common/Pagination';
import DocumentUploadModal from '../../../components/common/DocumentUploadModal';
import DocumentViewerModal from '../../../components/common/DocumentViewerModal';
import { Plus, Edit, Trash2, Search, FileText, Eye, ChevronUp, ChevronDown, ChevronsUpDown, ClipboardList } from 'lucide-react';
import { useSort } from '../../../hooks/useSort';
import { getPersonNameParts, getPersonNombre, getPersonApellido, PERSON_NAME_SORT_ACCESSORS } from '../../../utils/personName';
import { withFederationScope, getClubId, sameClubId } from '../../../utils/apiHelpers';
import { matchesSearch } from '../../../utils/searchUtils';
import { getCategoriaLabel, getEstadoPagoLabel, getEstadoPagoColor, TIPO_DOCUMENTO_MAP, getEstadoFichajeColor, getEstadoAptoColor } from '../../../utils/enums';
import { TutorStatusCell, calcEdad } from '../../../components/common/TutorStatusCell';
import './Atletas.css';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import AtletaDetailModal from './components/AtletaDetailModal';
import ExportAtletasModal from './components/ExportAtletasModal';
import { buildAtletaUpdatePayload, getParticipanteId } from '../../../utils/atletaUtils';
import { useDevice } from '../../../hooks/useDevice';
import MobileCard from '../../../components/common/MobileCard';
import PageHeader from '../../../components/common/PageHeader';

import notify from '../../../services/notify';
const shortFichaje = (v) => ({ 0: 'Pend. rev.', 1: 'Observado', 2: 'Aprobado', 3: 'Rechazado', 4: 'Baja' }[Number(v)] ?? '—');
const shortApto = (v) => ({
    Vigente: 'Apto OK',
    PorVencer: 'Apto x vencer',
    Vencido: 'Apto venc.',
    Faltante: 'Sin apto',
    SinVencimientoInformado: 'Sin venc.',
}[v] ?? 'Apto');
const shortHab = (ok) => (ok ? 'Habilitado' : 'No hab.');

/** Misma fuente que SportTrack: nombre de catálogo; fallback al enum SIGDEF. */
const formatCategoria = (atleta) => {
    const nombre = atleta?.categoriaNombre ?? atleta?.CategoriaNombre;
    if (nombre) return nombre;
    const categoria = atleta?.categoria ?? atleta?.Categoria;
    if (categoria != null && categoria !== '') {
        return getCategoriaLabel(categoria);
    }
    const categoriaId = atleta?.categoriaId ?? atleta?.CategoriaId;
    if (categoriaId != null) {
        return getCategoriaLabel(categoriaId);
    }
    return '-';
};

const normalizeAtleta = (a) => {
    const tutorInfoRaw = a.tutorInfo ?? a.TutorInfo ?? null;
    const tutorInfo = tutorInfoRaw
        ? {
              ...tutorInfoRaw,
              nombre: tutorInfoRaw.nombre ?? tutorInfoRaw.Nombre ?? '',
              apellido: tutorInfoRaw.apellido ?? tutorInfoRaw.Apellido ?? '',
              documento: tutorInfoRaw.documento ?? tutorInfoRaw.Documento ?? '',
              telefono: tutorInfoRaw.telefono ?? tutorInfoRaw.Telefono ?? '',
          }
        : null;

    const fechaRaw =
        a.fechaNacimiento ??
        a.FechaNacimiento ??
        a.participante?.fechaNacimiento ??
        a.Participante?.FechaNacimiento ??
        a.persona?.fechaNacimiento ??
        null;
    const fechaNacimiento = calcEdad(fechaRaw) != null ? fechaRaw : null;

    const edad =
        a.edad != null && Number(a.edad) >= 0 && Number(a.edad) <= 120
            ? Number(a.edad)
            : a.Edad != null && Number(a.Edad) >= 0 && Number(a.Edad) <= 120
              ? Number(a.Edad)
              : calcEdad(fechaNacimiento);

    const tieneTutor =
        Boolean(tutorInfo) ||
        Boolean(a.tieneTutor) ||
        (Array.isArray(a.tutores) && a.tutores.length > 0) ||
        (Array.isArray(a.Tutores) && a.Tutores.length > 0);

    const estadoFichaje = Number(a.estadoFichaje ?? a.EstadoFichaje ?? 0);
    const dadoDeBaja = Boolean(a.dadoDeBaja ?? a.DadoDeBaja) || estadoFichaje === 4;

    const { nombre, apellido } = getPersonNameParts(a);

    return {
        ...a,
        idPersona: a.idPersona ?? a.IdPersona ?? a.participanteId ?? a.ParticipanteId,
        nombre,
        apellido,
        nombrePersona: a.nombrePersona ?? a.NombrePersona ?? (`${nombre} ${apellido}`.trim() || '-'),
        documento: a.documento ?? a.Documento ?? '-',
        nombreClub: a.nombreClub ?? a.NombreClub ?? 'Agente Libre',
        categoria: a.categoria ?? a.Categoria ?? null,
        categoriaId: a.categoriaId ?? a.CategoriaId ?? null,
        categoriaNombre: a.categoriaNombre ?? a.CategoriaNombre ?? null,
        perteneceSeleccion: a.perteneceSeleccion ?? a.PerteneceSeleccion ?? false,
        estadoPago: a.estadoPago ?? a.EstadoPago,
        estadoFichaje,
        dadoDeBaja,
        esDelegado: Boolean(a.esDelegado ?? a.EsDelegado),
        esTutor: Boolean(a.esTutor ?? a.EsTutor),
        esEntrenador: Boolean(a.esEntrenador ?? a.EsEntrenador),
        estadoApto: a.estadoApto ?? a.EstadoApto ?? 'Faltante',
        estaHabilitado: !!(a.estaHabilitado ?? a.EstaHabilitado),
        fechaCreacion: a.fechaCreacion ?? a.FechaCreacion,
        tutorInfo,
        fechaNacimiento,
        edad,
        tieneTutor,
        cantidadDocumentos: a.cantidadDocumentos ?? a.CantidadDocumentos ?? 0,
    };
};
const AtletasList = () => {
    const { isNative, isMobile } = useDevice();
    const isMobileView = isMobile || isNative;
    const { fedId } = useParams();                          // Presente cuando el SuperAdmin entra a /superadmin/federacion/:fedId/atletas
    const isSuperAdminView = Boolean(fedId);
    const backTo = isSuperAdminView ? `/superadmin/federacion/${fedId}` : '/dashboard';
    const [atletas, setAtletas] = useState([]);
    // ... rest of state
    const [loading, setLoading] = useState(true);
    const [selectedAtleta, setSelectedAtleta] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [showExportModal, setShowExportModal] = useState(false);
    
    // Sort logic
    const { items: sortedAtletas, requestSort, sortConfig } = useSort(
        atletas,
        { key: null, direction: 'asc' },
        PERSON_NAME_SORT_ACCESSORS
    );

    // Upload Modal State
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [selectedAthleteForUpload, setSelectedAthleteForUpload] = useState(null);
    
    // Viewer Modal State
    const [showViewerModal, setShowViewerModal] = useState(false);
    const [selectedAthleteForViewer, setSelectedAthleteForViewer] = useState(null);
    const [existingDocuments, setExistingDocuments] = useState([]);
    
    const [searchTerm, setSearchTerm] = useState('');
    const [showDadosDeBaja, setShowDadosDeBaja] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const navigate = useNavigate();
    
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);
    const [clubs, setClubs] = useState([]);
    const [selectedClubForBulk, setSelectedClubForBulk] = useState('');
    const [bulkStatus, setBulkStatus] = useState(1); // Default to 'Pagado'
    const [bulkUpdating, setBulkUpdating] = useState(false);
    
    // Confirmation Modal States
    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: null,
        type: 'info'
    });
    
    // Debounce state for searchTerm
    const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchTerm(searchTerm);
            setCurrentPage(1); // Reset page on search
        }, 500);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    useEffect(() => {
        loadAtletas();
        loadClubs();
    }, [currentPage, itemsPerPage, debouncedSearchTerm, fedId, showDadosDeBaja, sortConfig.key, sortConfig.direction]);

    const loadClubs = async () => {
        try {
            const data = await api.get(withFederationScope('/Clubes', fedId));
            setClubs(data || []);
        } catch (error) {
            console.error('Error cargando clubes:', error);
        }
    };

    const handleBulkUpdate = async () => {
        if (!selectedClubForBulk) {
            notify.warning('Por favor selecciona un club.');
            return;
        }

        const clubName = clubs.find(c => c.idClub === parseInt(selectedClubForBulk))?.nombre || 'el club seleccionado';
        const statusLabel = getEstadoPagoLabel(bulkStatus).toUpperCase();

        setConfirmModal({
            isOpen: true,
            title: 'Confirmar Actualización Masiva',
            message: `¿Estás seguro de marcar como ${statusLabel} a TODOS los atletas del club "${clubName}"? Esta acción no se puede deshacer de forma masiva.`,
            type: 'danger',
            onConfirm: executeBulkUpdate
        });
    };

    const executeBulkUpdate = async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        setBulkUpdating(true);
        try {
            const allAtletas = await api.get(withFederationScope('/Atleta', fedId));
            const clubAtletas = allAtletas.filter((a) => sameClubId(a, selectedClubForBulk));
            
            let count = 0;
            for (const atleta of clubAtletas) {
                const participanteId = getParticipanteId(atleta);
                const payload = buildAtletaUpdatePayload(atleta, { estadoPago: bulkStatus });
                await api.put(`/Atleta/${participanteId}`, payload);
                count++;
            }
            
            setConfirmModal({
                isOpen: true,
                title: 'Actualización Exitosa',
                message: `Se han actualizado ${count} atletas del club con éxito.`,
                type: 'success',
                showCancel: false,
                onConfirm: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
            });
            loadAtletas();
        } catch (error) {
            console.error('Error en actualización masiva:', error);
            setConfirmModal({
                isOpen: true,
                title: 'Error',
                message: 'Ocurrió un error al intentar actualizar los atletas.',
                type: 'danger',
                showCancel: false,
                onConfirm: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
            });
        } finally {
            setBulkUpdating(false);
        }
    };

    const loadAtletas = async () => {
        try {
            setLoading(true);

            // Intentar endpoint paginado primero
            try {
                const sortQuery = sortConfig.key
                    ? `&sortBy=${encodeURIComponent(sortConfig.key)}&sortDir=${encodeURIComponent(sortConfig.direction)}`
                    : '';
                const response = await api.get(withFederationScope(
                    `/Atleta/paged?pageNumber=${currentPage}&pageSize=${itemsPerPage}&searchTerm=${encodeURIComponent(debouncedSearchTerm)}&incluirDadosDeBaja=${showDadosDeBaja}${sortQuery}`,
                    fedId
                ));
                
                if (response && response.data) {
                    const normalizedAll = (response.data || []).map(normalizeAtleta);
                    const normalized = showDadosDeBaja
                        ? normalizedAll
                        : normalizedAll.filter((a) => !a.dadoDeBaja);
                    const relaciones = await api.get(withFederationScope('/AtletaTutor', fedId)).catch(() => []);
                    const conTutor = new Set(
                        (Array.isArray(relaciones) ? relaciones : [])
                            .map((r) => Number(r.idAtleta ?? r.IdAtleta ?? r.participanteId ?? r.ParticipanteId))
                            .filter((id) => Number.isFinite(id))
                    );
                    setAtletas(normalized.map((a) => ({
                        ...a,
                        tieneTutor: Boolean(a.tieneTutor) || conTutor.has(Number(a.idPersona)),
                    })));
                    setTotalPages(response.totalPages || 1);
                    setTotalRecords(response.totalRecords || 0);
                    return;
                }
            } catch (pagedError) {
                console.warn('Endpoint /Atleta/paged no disponible, usando fallback:', pagedError.message);
            }

            // Fallback: usar /Atleta completo con paginación client-side
            // El backend ya filtra por IdFederacion cuando se envía ?idFederacion= (TenantProvider)
            const allAtletas = await api.get(withFederationScope(`/Atleta?incluirDadosDeBaja=${showDadosDeBaja}`, fedId));
            let atletasArray = Array.isArray(allAtletas) ? allAtletas : [];

            // Normalizar campos
            const normalizedRaw = atletasArray.map(a => {
                const base = normalizeAtleta(a);
                return {
                    ...base,
                    nombrePersona: base.nombrePersona !== '-'
                        ? base.nombrePersona
                        : (a.persona ? `${a.persona.nombre} ${a.persona.apellido}` : '-'),
                    documento: base.documento !== '-'
                        ? base.documento
                        : (a.persona?.documento || '-'),
                    nombreClub: a.nombreClub || a.club?.nombre || base.nombreClub,
                    tutorInfo: base.tutorInfo || (a.tutores?.[0] ? {
                        nombre: a.tutores[0].nombreTutor?.split(' ')[0] || '',
                        apellido: a.tutores[0].nombreTutor?.split(' ').slice(1).join(' ') || '',
                        documento: '',
                        telefono: ''
                    } : null),
                    fechaNacimiento:
                        base.fechaNacimiento ||
                        a.persona?.fechaNacimiento ||
                        a.participante?.fechaNacimiento ||
                        a.Participante?.FechaNacimiento ||
                        null,
                    edad: base.edad ?? calcEdad(
                        a.persona?.fechaNacimiento ||
                        a.participante?.fechaNacimiento ||
                        a.Participante?.FechaNacimiento
                    ),
                };
            });

            const normalized = showDadosDeBaja
                ? normalizedRaw
                : normalizedRaw.filter((a) => !a.dadoDeBaja);

            // Filtrar por búsqueda (tokens: orden y mayúsculas no importan)
            const filtered = debouncedSearchTerm
                ? normalized.filter((a) =>
                    matchesSearch(
                        debouncedSearchTerm,
                        a.nombrePersona,
                        a.documento,
                        a.nombreClub
                    )
                )
                : normalized;

            const total = filtered.length;
            const totalPgs = Math.max(1, Math.ceil(total / itemsPerPage));
            const paginated = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

            const relaciones = await api.get(withFederationScope('/AtletaTutor', fedId)).catch(() => []);
            const conTutor = new Set(
                (Array.isArray(relaciones) ? relaciones : [])
                    .map((r) => Number(r.idAtleta ?? r.IdAtleta ?? r.participanteId ?? r.ParticipanteId))
                    .filter((id) => Number.isFinite(id))
            );

            setAtletas(paginated.map((a) => ({
                ...a,
                tieneTutor: Boolean(a.tieneTutor) || conTutor.has(Number(a.idPersona)),
            })));
            setTotalPages(totalPgs);
            setTotalRecords(total);
        } catch (error) {
            console.error('Error cargando atletas:', error);
        } finally {
            setLoading(false);
        }
    };


    const loadDocuments = async (personId) => {
        try {
            const docs = await api.get(`/Documentacion/persona/${personId}`);
            setExistingDocuments(docs || []);
        } catch (error) {
            console.error('Error cargando documentos:', error);
            setExistingDocuments([]);
        }
    };

    const handleRowClick = (atleta) => {
        setSelectedAtleta(atleta);
        setShowModal(true);
    };

    const handleCloseModal = () => {
        setShowModal(false);
        setSelectedAtleta(null);
    };

    const currentAtletas = atletas;

    const handlePageChange = (pageNumber) => {
        setCurrentPage(pageNumber);
    };

    return (
        <div className={`page-container ${isMobileView ? 'mobile-view' : ''}`}>
            {isSuperAdminView && (
                <div style={{
                    background: 'linear-gradient(135deg, rgba(59,130,246,0.12) 0%, rgba(139,92,246,0.08) 100%)',
                    border: '1px solid rgba(59,130,246,0.3)',
                    borderRadius: '10px',
                    padding: '0.7rem 1.1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    marginBottom: '1rem'
                }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Modo Supervisión SuperAdmin</span>
                </div>
            )}

            <PageHeader
                title={isSuperAdminView ? 'Atletas de la Federación' : (isMobileView ? 'Atletas' : 'Gestión de Atletas')}
                backTo={backTo}
                backLabel={isSuperAdminView ? 'Dashboard federación' : 'Dashboard'}
                actions={(
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        {!isSuperAdminView && (
                            <Button variant="secondary" onClick={() => navigate('/dashboard/solicitudes')}>
                                <ClipboardList size={18} /> Solicitudes
                            </Button>
                        )}
                        {!isMobileView && (
                            <Button variant="secondary" onClick={() => setShowExportModal(true)}>
                                <FileText size={20} /> Exportar Excel
                            </Button>
                        )}
                        <Button onClick={() => {
                            const nuevoPath = isSuperAdminView
                                ? `/superadmin/federacion/${fedId}/atletas/nuevo`
                                : '/dashboard/atletas/nuevo';
                            navigate(nuevoPath, { state: { returnPath: isSuperAdminView ? `/superadmin/federacion/${fedId}/atletas` : '/dashboard/atletas' } });
                        }}>
                            <Plus size={20} /> Nuevo
                        </Button>
                    </div>
                )}
            />

            {isMobileView ? (
                <div className="mobile-list-container">
                    <div className="mobile-search" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <FormField icon={Search} placeholder="Buscar atleta..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={showDadosDeBaja}
                                onChange={(e) => {
                                    setShowDadosDeBaja(e.target.checked);
                                    setCurrentPage(1);
                                }}
                            />
                            Mostrar dados de baja
                        </label>
                    </div>
                    {loading ? (
                        <p className="text-center">Cargando...</p>
                    ) : atletas.length === 0 ? (
                        <p className="text-center">No hay atletas registrados</p>
                    ) : (
                        atletas.map(atleta => (
                            <MobileCard 
                                key={atleta.idPersona}
                                title={atleta.nombrePersona}
                                subtitle={atleta.nombreClub}
                                badge={
                                    atleta.dadoDeBaja
                                        ? <span className="badge badge-danger">Dado de baja</span>
                                        : (atleta.perteneceSeleccion ? <span className="badge badge-success">Selección</span> : null)
                                }
                                details={[
                                    { label: 'DNI', value: atleta.documento },
                                    { label: 'Categoría', value: formatCategoria(atleta) },
                                    {
                                        label: 'Tutor',
                                        value: (
                                            <TutorStatusCell
                                                edad={atleta.edad}
                                                tieneTutor={atleta.tieneTutor}
                                                fechaNacimiento={atleta.fechaNacimiento}
                                                categoria={atleta.categoria}
                                                categoriaId={atleta.categoriaId}
                                                categoriaNombre={atleta.categoriaNombre}
                                            />
                                        ),
                                    },
                                    { label: 'Estado', value: (
                                        <div className="status-stack">
                                            <span className={`badge badge-sm badge-${getEstadoPagoColor(atleta.estadoPago)}`}>
                                                {getEstadoPagoLabel(atleta.estadoPago)}
                                            </span>
                                            <span className={`badge badge-sm badge-${getEstadoFichajeColor(atleta.estadoFichaje)}`}>
                                                {shortFichaje(atleta.estadoFichaje)}
                                            </span>
                                        </div>
                                    )},
                                ]}
                                actions={
                                    <div className="flex gap-2">
                                        <Button variant="ghost" size="sm" onClick={(e) => {
                                            e.stopPropagation();
                                            navigate(`/dashboard/atletas/editar/${atleta.idPersona}`);
                                        }}>
                                            <Edit size={18} />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            title="Subir documentos"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedAthleteForUpload(atleta);
                                                loadDocuments(atleta.idPersona);
                                                setShowUploadModal(true);
                                            }}
                                        >
                                            <Plus size={18} className="text-primary" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            title="Ver documentos"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedAthleteForViewer(atleta);
                                                setShowViewerModal(true);
                                            }}
                                        >
                                            <Eye size={18} className="text-primary" />
                                        </Button>
                                    </div>
                                }
                                onClick={() => handleRowClick(atleta)}
                            />
                        ))
                    )}
                    <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={handlePageChange} />
                </div>
            ) : (
                <Card>
                    <div className="filters-bar" style={{ display: 'flex', justifyContent: 'space-between', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <div style={{ flex: 1, minWidth: '260px', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1, minWidth: '220px' }}>
                                <FormField icon={Search} placeholder="Buscar por nombre, DNI, club..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                            </div>
                            <label
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.45rem',
                                    fontSize: '0.84rem',
                                    color: 'var(--text-secondary)',
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                    userSelect: 'none',
                                }}
                            >
                                <input
                                    type="checkbox"
                                    checked={showDadosDeBaja}
                                    onChange={(e) => {
                                        setShowDadosDeBaja(e.target.checked);
                                        setCurrentPage(1);
                                    }}
                                />
                                Mostrar dados de baja
                            </label>
                        </div>
                        
                        <div className="bulk-actions" style={{ 
                            display: 'flex', 
                            gap: '0.75rem', 
                            alignItems: 'center', 
                            padding: '0.5rem 1rem', 
                            backgroundColor: 'rgba(255, 255, 255, 0.03)', 
                            borderRadius: '12px',
                            border: '1px solid var(--border-color)'
                        }}>
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                Pago x Club:
                            </span>
                            <select 
                                className="form-input" 
                                style={{ width: '150px', padding: '0.4rem', fontSize: '0.85rem' }}
                                value={selectedClubForBulk}
                                onChange={(e) => setSelectedClubForBulk(e.target.value)}
                            >
                                <option value="">Seleccionar Club</option>
                                {clubs.map(club => (
                                    <option key={club.idClub} value={club.idClub}>{club.nombre}</option>
                                ))}
                            </select>
                            <select 
                                className="form-input" 
                                style={{ width: '120px', padding: '0.4rem', fontSize: '0.85rem' }}
                                value={bulkStatus}
                                onChange={(e) => setBulkStatus(parseInt(e.target.value))}
                            >
                                <option value={1}>Pagado</option>
                                <option value={0}>Pendiente</option>
                                <option value={2}>Vencido</option>
                                <option value={3}>Parcial</option>
                            </select>
                            <Button 
                                variant="primary" 
                                size="sm" 
                                onClick={handleBulkUpdate} 
                                disabled={bulkUpdating || !selectedClubForBulk}
                                isLoading={bulkUpdating}
                            >
                                Aplicar
                            </Button>
                        </div>
                    </div>

                    <div className="table-responsive">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th className="sortable-header" onClick={() => requestSort('nombre')}>
                                        <div className="header-content">
                                            Nombre
                                            {sortConfig.key === 'nombre' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('apellido')}>
                                        <div className="header-content">
                                            Apellido
                                            {sortConfig.key === 'apellido' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('documento')}>
                                        <div className="header-content">
                                            DNI
                                            {sortConfig.key === 'documento' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('edad')}>
                                        <div className="header-content">
                                            Edad
                                            {sortConfig.key === 'edad' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('nombreClub')}>
                                        <div className="header-content">
                                            Club
                                            {sortConfig.key === 'nombreClub' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('categoria')}>
                                        <div className="header-content">
                                            Categoría
                                            {sortConfig.key === 'categoria' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('fechaCreacion')}>
                                        <div className="header-content">
                                            Fecha Alta
                                            {sortConfig.key === 'fechaCreacion' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th>Tutor</th>
                                    <th>Selección</th>
                                    <th className="atletas-col-estado">Estado</th>
                                    <th className="atletas-col-docs">Documentación</th>
                                    <th className="atletas-col-actions">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan="12" className="text-center">Cargando...</td></tr>
                                ) : atletas.length === 0 ? (
                                    <tr><td colSpan="12" className="text-center">No hay atletas registrados</td></tr>
                                ) : (
                                    sortedAtletas.map((atleta) => (
                                        <tr
                                            key={atleta.idPersona}
                                            onClick={() => handleRowClick(atleta)}
                                            style={{ cursor: 'pointer', opacity: atleta.dadoDeBaja ? 0.72 : 1 }}
                                            className="hover:bg-gray-50"
                                        >
                                            <td>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                                    <span>{getPersonNombre(atleta) || '-'}</span>
                                                    {atleta.dadoDeBaja && (
                                                        <span className="badge badge-sm badge-danger">Dado de baja</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td>{getPersonApellido(atleta) || '-'}</td>
                                            <td>{atleta.documento}</td>
                                            <td>{atleta.edad !== null ? `${atleta.edad} ` : '-'}</td>
                                            <td>{atleta.nombreClub || '-'}</td>
                                            <td>{formatCategoria(atleta)}</td>
                                            <td>
                                                {atleta.fechaCreacion ? (
                                                    <div style={{ fontSize: '0.85rem' }}>
                                                        {new Date(atleta.fechaCreacion).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                                                        <br />
                                                        {new Date(atleta.fechaCreacion).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                                                    </div>
                                                ) : '-'}
                                            </td>
                                            <td className="text-center">
                                                <TutorStatusCell
                                                    edad={atleta.edad}
                                                    tieneTutor={atleta.tieneTutor}
                                                    fechaNacimiento={atleta.fechaNacimiento}
                                                    categoria={atleta.categoria}
                                                    categoriaId={atleta.categoriaId}
                                                    categoriaNombre={atleta.categoriaNombre}
                                                    title={
                                                        atleta.tutorInfo
                                                            ? `Tutor: ${atleta.tutorInfo.nombre} ${atleta.tutorInfo.apellido}`.trim()
                                                            : undefined
                                                    }
                                                />
                                            </td>
                                            <td>
                                                {atleta.perteneceSeleccion ? (
                                                    <span className="badge badge-success">Sí</span>
                                                ) : (
                                                    <span className="badge badge-secondary">No</span>
                                                )}
                                            </td>
                                            <td className="atletas-col-estado">
                                                <div className="status-stack">
                                                    <span className={`badge badge-sm badge-${getEstadoPagoColor(atleta.estadoPago)}`}>
                                                        {getEstadoPagoLabel(atleta.estadoPago)}
                                                    </span>
                                                    <span className={`badge badge-sm badge-${getEstadoFichajeColor(atleta.estadoFichaje)}`}>
                                                        {shortFichaje(atleta.estadoFichaje)}
                                                    </span>
                                                    <span className={`badge badge-sm badge-${getEstadoAptoColor(atleta.estadoApto)}`}>
                                                        {shortApto(atleta.estadoApto)}
                                                    </span>
                                                    <span className={`badge badge-sm badge-${atleta.estaHabilitado ? 'success' : 'secondary'}`}>
                                                        {shortHab(atleta.estaHabilitado)}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="docs-col atletas-col-docs">
                                                <div
                                                    className="docs-cell"
                                                    onClick={(e) => e.stopPropagation()}
                                                    title={`${atleta.cantidadDocumentos || 0} de ${Object.keys(TIPO_DOCUMENTO_MAP).length} documentos`}
                                                >
                                                    <div className="docs-cell-actions">
                                                        <button
                                                            type="button"
                                                            className="docs-icon-btn"
                                                            title="Subir documento"
                                                            onClick={() => {
                                                                setSelectedAthleteForUpload(atleta);
                                                                loadDocuments(atleta.idPersona);
                                                                setShowUploadModal(true);
                                                            }}
                                                        >
                                                            <Plus size={14} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="docs-icon-btn"
                                                            title="Ver documentos"
                                                            onClick={() => {
                                                                setSelectedAthleteForViewer(atleta);
                                                                setShowViewerModal(true);
                                                            }}
                                                        >
                                                            <Eye size={14} />
                                                        </button>
                                                    </div>
                                                    <div className="docs-cell-meter">
                                                        <div className="docs-segments">
                                                            {Object.keys(TIPO_DOCUMENTO_MAP).map((key, i) => (
                                                                <span
                                                                    key={key}
                                                                    className={`docs-segment ${(atleta.cantidadDocumentos || 0) > i ? 'filled' : ''}`}
                                                                />
                                                            ))}
                                                        </div>
                                                        <span className="docs-count">
                                                            {atleta.cantidadDocumentos || 0}/{Object.keys(TIPO_DOCUMENTO_MAP).length}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="atletas-col-actions">
                                                <div className="actions-cell" onClick={(e) => e.stopPropagation()}>
                                                    <Button variant="ghost" size="sm" onClick={() => navigate(`/dashboard/atletas/editar/${atleta.idPersona}`, { state: { returnPath: '/dashboard/atletas' } })}>
                                                        <Edit size={18} />
                                                    </Button>
                                                    <Button variant="ghost" size="sm" className="text-danger">
                                                        <Trash2 size={18} />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={handlePageChange} />
                </Card>
            )}

            <AtletaDetailModal
                isOpen={showModal}
                onClose={handleCloseModal}
                athlete={selectedAtleta}
                onRefresh={loadAtletas}
                returnPath={fedId ? `/superadmin/federacion/${fedId}/atletas` : '/dashboard/atletas'}
            />

            <ExportAtletasModal
                isOpen={showExportModal}
                onClose={() => setShowExportModal(false)}
                fedId={fedId}
                clubs={clubs}
                initialIncludeBaja={showDadosDeBaja}
            />

            {/* Document Upload Modal */}
            {showUploadModal && selectedAthleteForUpload && (
                <DocumentUploadModal
                    isOpen={showUploadModal}
                    onClose={() => {
                        setShowUploadModal(false);
                        setSelectedAthleteForUpload(null);
                    }}
                    onSuccess={() => {
                        // Reload athletes to update status if necessary (though simplified status logic might not change immediately without deeper check)
                        loadAtletas();
                    }}
                    personName={selectedAthleteForUpload.nombrePersona}
                    personId={selectedAthleteForUpload.idPersona}
                    existingDocuments={existingDocuments}
                />
            )}

            {/* Document Viewer Modal */}
            {showViewerModal && selectedAthleteForViewer && (
                <DocumentViewerModal
                    isOpen={showViewerModal}
                    onClose={() => {
                        setShowViewerModal(false);
                        setSelectedAthleteForViewer(null);
                    }}
                    personName={selectedAthleteForViewer.nombrePersona}
                    personDocumento={selectedAthleteForViewer.documento}
                    personId={selectedAthleteForViewer.idPersona}
                />
            )}

            {/* Confirmation Modal */}
            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                type={confirmModal.type}
                showCancel={confirmModal.showCancel !== false}
                onConfirm={confirmModal.onConfirm}
                onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
            />

        </div>
    );
};

export default AtletasList;
