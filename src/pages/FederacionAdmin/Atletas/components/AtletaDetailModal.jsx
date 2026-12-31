import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit, Plus, FileText, XCircle, Eye, CheckCircle2, AlertCircle, UserX } from 'lucide-react';
import { api } from '../../../../services/api';
import Modal from '../../../../components/common/Modal';
import Button from '../../../../components/common/Button';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import DocumentUploadModal from '../../../../components/common/DocumentUploadModal';
import DocumentViewerModal from '../../../../components/common/DocumentViewerModal';
import FichaMedicaAtleta from '../../../../components/common/FichaMedicaAtleta';
import { finAptoISO, estadoAptoDesdeDocumento, formatDia, formatCarga } from '../../../../utils/vigencia';
import {
    CATEGORIA_MAP,
    getCategoriaLabel,
    resolveAtletaCategoria,
    getEstadoPagoColor,
    getEstadoFichajeLabel,
    getEstadoFichajeColor,
    getEstadoAptoLabel,
    getEstadoAptoColor,
    getSexoLabel,
    getParentescoLabel,
} from '../../../../utils/enums';
import AssignTutorModal from './AssignTutorModal';
import { buildAtletaUpdatePayload, getParticipanteId, resolveAtletaSecondaryRoles, formatSecondaryRolesLabel } from '../../../../utils/atletaUtils';
import { calcEdad } from '../../../../components/common/TutorStatusCell';
import useFederacionConfig from '../../../../hooks/useFederacionConfig';
import FichajeService from '../../../../services/fichajeService';
import notify from '../../../../services/notify';
import './AtletaDetailModal.css';

const formatDateNoShift = (raw) => {
    if (!raw) return '—';
    const str = String(raw).trim();
    const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-AR');
};

const selectBadgeStyle = {
    fontSize: '0.7rem',
    padding: '0px 20px 0px 6px',
    border: 'none',
    cursor: 'pointer',
    appearance: 'none',
    backgroundImage: 'url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'white\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3e%3cpolyline points=\'6 9 12 15 18 9\'%3e%3c/polyline%3e%3c/svg%3e")',
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 4px center',
    backgroundSize: '12px',
};

const AtletaDetailModal = ({ isOpen, onClose, athlete, onRefresh, returnPath = '/dashboard/atletas' }) => {
    const navigate = useNavigate();
    const superAdminFedMatch = returnPath.match(/^\/superadmin\/federacion\/([^/]+)/);
    const { nombreBeca1, nombreBeca2 } = useFederacionConfig(superAdminFedMatch?.[1] || null);
    const [localAthlete, setLocalAthlete] = useState(athlete);
    const [cargandoDetalle, setCargandoDetalle] = useState(false);
    const [savingField, setSavingField] = useState(null);
    const [tutores, setTutores] = useState([]);
    const [loadingTutor, setLoadingTutor] = useState(false);
    const [showAssignTutorModal, setShowAssignTutorModal] = useState(false);
    const [selectedTutorDetail, setSelectedTutorDetail] = useState(null);

    const [showUploadModal, setShowUploadModal] = useState(false);
    const [showViewerModal, setShowViewerModal] = useState(false);
    const [existingDocuments, setExistingDocuments] = useState([]);
    const [aptoDocumento, setAptoDocumento] = useState({ cargado: false, doc: null });

    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: null,
        type: 'danger',
    });
    const [fichajeLoading, setFichajeLoading] = useState(false);
    const [bajaRolLoading, setBajaRolLoading] = useState(false);
    const [fichajeMotivoModal, setFichajeMotivoModal] = useState(null); // 'observar' | 'rechazar'
    const [motivoFichaje, setMotivoFichaje] = useState('');

    useEffect(() => {
        if (isOpen && athlete) {
            setLocalAthlete(athlete);
            let cancelled = false;
            const pid = getParticipanteId(athlete);

            // Hidratar de forma independiente (/Atleta/{id} primero, sin bloquearse por /Persona/{id})
            if (pid != null) {
                setCargandoDetalle(true);
                let pendientes = 2;
                const marcarDetalleListo = () => {
                    pendientes -= 1;
                    if (pendientes <= 0 && !cancelled) setCargandoDetalle(false);
                };
                const pickStr = (...vals) => {
                    for (const v of vals) {
                        if (v != null && String(v).trim() !== '' && String(v).trim() !== '-') {
                            return String(v).trim();
                        }
                    }
                    return '';
                };

                const extractSexo = (...sources) => {
                    let sexoId = null;
                    let sexoDisplay = '';
                    for (const src of sources) {
                        if (!src || typeof src !== 'object') continue;
                        const raw = src.sexoId ?? src.SexoId ?? src.sexo ?? src.Sexo ?? null;
                        if (sexoId == null && raw != null) {
                            if (typeof raw === 'object') {
                                sexoId = raw.id ?? raw.Id ?? null;
                            } else if (Number.isFinite(Number(raw)) && Number(raw) > 0) {
                                sexoId = Number(raw);
                            }
                        }
                        if (!sexoDisplay) {
                            const disp = pickStr(
                                src.sexoDisplay,
                                src.SexoDisplay,
                                raw && typeof raw === 'object' ? (raw.nombre ?? raw.Nombre) : null
                            );
                            if (disp && !disp.includes('SportTrack_Sigdef')) {
                                sexoDisplay = disp;
                            }
                        }
                    }
                    return { sexoId, sexoDisplay };
                };

                api.get(`/Atleta/${pid}`, { silentErrors: true, skipAudit: true })
                    .then((detail) => {
                        if (cancelled || !detail) return;
                        const pDetail =
                            detail.participante ??
                            detail.Participante ??
                            detail.persona ??
                            detail.Persona ??
                            {};
                        const detailFecha =
                            detail.fechaNacimiento ??
                            detail.FechaNacimiento ??
                            pDetail.fechaNacimiento ??
                            pDetail.FechaNacimiento ??
                            null;
                        const { sexoId, sexoDisplay } = extractSexo(pDetail, detail);

                        setLocalAthlete((prev) => {
                            const base = prev || athlete;
                            const fechaFinal = detailFecha ?? base?.fechaNacimiento ?? null;
                            return {
                                ...base,
                                participante: detail.participante ?? detail.Participante ?? base?.participante,
                                idClub: detail.idClub ?? detail.IdClub ?? detail.club?.idClub ?? base?.idClub ?? null,
                                club: detail.club ?? detail.Club ?? base?.club ?? null,
                                nombreClub:
                                    detail.club?.nombre ??
                                    detail.Club?.Nombre ??
                                    detail.nombreClub ??
                                    detail.NombreClub ??
                                    base?.nombreClub ??
                                    'Agente Libre',
                                email: pickStr(pDetail.email, pDetail.Email, detail.email, detail.Email, base?.email),
                                telefono: pickStr(pDetail.telefono, pDetail.Telefono, detail.telefono, detail.Telefono, base?.telefono),
                                direccion: pickStr(pDetail.direccion, pDetail.Direccion, detail.direccion, detail.Direccion, base?.direccion),
                                sexoId: sexoId ?? base?.sexoId ?? null,
                                sexoDisplay: sexoDisplay || base?.sexoDisplay || '',
                                fechaNacimiento: fechaFinal,
                                edad:
                                    detail.edad ??
                                    detail.Edad ??
                                    base?.edad ??
                                    calcEdad(fechaFinal),
                                fechaCreacion: detail.fechaCreacion ?? detail.FechaCreacion ?? base?.fechaCreacion ?? null,
                                estadoFichaje: detail.estadoFichaje ?? detail.EstadoFichaje ?? base?.estadoFichaje,
                                estaHabilitado: detail.estaHabilitado ?? detail.EstaHabilitado ?? base?.estaHabilitado,
                                estadoApto: detail.estadoApto ?? detail.EstadoApto ?? base?.estadoApto,
                                motivosBloqueo: detail.motivosBloqueo ?? detail.MotivosBloqueo ?? base?.motivosBloqueo ?? [],
                                becadoEnard: detail.becadoEnard ?? detail.BecadoEnard ?? base?.becadoEnard ?? false,
                                becadoSdn: detail.becadoSdn ?? detail.BecadoSdn ?? base?.becadoSdn ?? false,
                                montoBeca: detail.montoBeca ?? detail.MontoBeca ?? base?.montoBeca ?? 0,
                                estadoPago: detail.estadoPago ?? detail.EstadoPago ?? base?.estadoPago,
                                fechaInicioAfiliacion: detail.fechaInicioAfiliacion ?? detail.FechaInicioAfiliacion ?? null,
                                fechaVencimientoAfiliacion: detail.fechaVencimientoAfiliacion ?? detail.FechaVencimientoAfiliacion ?? null,
                                presentoAptoMedico: detail.presentoAptoMedico ?? detail.PresentoAptoMedico ?? base?.presentoAptoMedico ?? false,
                                fechaAptoMedico: detail.fechaAptoMedico ?? detail.FechaAptoMedico ?? base?.fechaAptoMedico ?? null,
                                fechaVencimientoApto: detail.fechaVencimientoApto ?? detail.FechaVencimientoApto ?? base?.fechaVencimientoApto ?? null,
                            };
                        });
                    })
                    .catch(() => {})
                    .finally(marcarDetalleListo);

                // Complemento independiente desde /Persona/{id} (ej. sexoId cuando /Atleta/{id} legacy no lo trae)
                api.get(`/Persona/${pid}`, { silentErrors: true, skipAudit: true })
                    .then((personaRes) => {
                        if (cancelled || !personaRes) return;
                        const { sexoId, sexoDisplay } = extractSexo(personaRes);
                        setLocalAthlete((prev) => {
                            const base = prev || athlete;
                            const fechaFinal =
                                base?.fechaNacimiento ??
                                personaRes.fechaNacimiento ??
                                personaRes.FechaNacimiento ??
                                null;
                            return {
                                ...base,
                                email: pickStr(base?.email, personaRes.email, personaRes.Email),
                                telefono: pickStr(base?.telefono, personaRes.telefono, personaRes.Telefono),
                                direccion: pickStr(base?.direccion, personaRes.direccion, personaRes.Direccion),
                                sexoId: base?.sexoId ?? sexoId ?? null,
                                sexoDisplay: base?.sexoDisplay || sexoDisplay || '',
                                fechaNacimiento: fechaFinal,
                                edad: base?.edad ?? calcEdad(fechaFinal),
                            };
                        });
                    })
                    .catch(() => {})
                    .finally(marcarDetalleListo);
            } else {
                setCargandoDetalle(false);
            }

            resolveAtletaSecondaryRoles(api, {
                id: pid,
                documento: athlete.documento ?? athlete.Documento ?? athlete.dni,
                data: athlete,
            }).then((meta) => {
                if (!cancelled) {
                    setLocalAthlete((prev) => (prev ? { ...prev, ...meta } : prev));
                }
            });
            return () => {
                cancelled = true;
            };
        }
    }, [isOpen, athlete]);

    useEffect(() => {
        if (isOpen && athlete) {
            fetchTutorInfo();
        } else {
            setTutores([]);
            setSelectedTutorDetail(null);
        }
    }, [isOpen, athlete]);

    const formatParentescoValue = (raw, fallbackTipo = '') => {
        if (raw != null && String(raw).trim() !== '') {
            const num = Number(raw);
            if (Number.isFinite(num)) {
                const mapped = getParentescoLabel(num);
                if (mapped && mapped !== 'Desconocido') return mapped;
            }
            const str = String(raw).trim();
            if (str && str !== 'Desconocido') return str;
        }
        return fallbackTipo && String(fallbackTipo).trim() ? String(fallbackTipo).trim() : '—';
    };

    const fetchTutorInfo = async () => {
        const pid = getParticipanteId(athlete);
        if (pid == null) {
            setTutores([]);
            return;
        }
        setLoadingTutor(true);
        try {
            const [relRes, tutoresListRes] = await Promise.all([
                api.get('/AtletaTutor', { silentErrors: true, skipAudit: true }).catch(() => []),
                api.get('/Tutor', { silentErrors: true, skipAudit: true }).catch(() => []),
            ]);
            const allRels = Array.isArray(relRes) ? relRes : [];
            const relaciones = allRels.filter((r) => {
                const relAtletaId = Number(
                    r.idAtleta ?? r.IdAtleta ?? r.participanteId ?? r.ParticipanteId
                );
                return relAtletaId === Number(pid);
            });
            const tutoresMap = new Map(
                (Array.isArray(tutoresListRes) ? tutoresListRes : []).map((x) => [
                    Number(x.participanteId ?? x.ParticipanteId ?? x.idPersona ?? x.IdPersona),
                    x,
                ])
            );

            if (relaciones.length > 0) {
                const tutoresPromesas = relaciones.map(async (rel) => {
                    const tutorId = rel.idTutor ?? rel.IdTutor;
                    const parentescoRaw = rel.parentesco ?? rel.Parentesco ?? rel.idParentesco ?? rel.IdParentesco;
                    const [tutorDto, personaRes] = await Promise.all([
                        api.get(`/Tutor/${tutorId}`, { silentErrors: true, skipAudit: true }).catch(() => null),
                        api.get(`/Persona/${tutorId}`, { silentErrors: true, skipAudit: true }).catch(() => null),
                    ]);

                    const tList = tutoresMap.get(Number(tutorId)) || {};
                    const t = tutorDto || {};
                    const tPart = t.participante || t.Participante || t.persona || t.Persona || {};
                    const p = personaRes || {};
                    const pickVal = (...vals) => {
                        for (const v of vals) {
                            if (v != null && String(v).trim() !== '' && String(v).trim() !== '-') {
                                return String(v).trim();
                            }
                        }
                        return '';
                    };

                    const nombre = pickVal(tPart.nombre, tPart.Nombre, p.nombre, p.Nombre, t.nombre, t.Nombre);
                    const apellido = pickVal(tPart.apellido, tPart.Apellido, p.apellido, p.Apellido, t.apellido, t.Apellido);
                    const nombreCompleto =
                        `${nombre} ${apellido}`.trim() ||
                        pickVal(tList.nombrePersona, tList.NombrePersona, t.nombrePersona, t.NombrePersona, rel.nombreTutor, rel.NombreTutor) ||
                        `Tutor #${tutorId}`;

                    const fechaNacimiento =
                        tPart.fechaNacimiento ??
                        tPart.FechaNacimiento ??
                        p.fechaNacimiento ??
                        p.FechaNacimiento ??
                        null;

                    const atletasRepresentados = Array.isArray(t.atletasTutores ?? t.AtletasTutores)
                        ? (t.atletasTutores ?? t.AtletasTutores).map((at) => ({
                              id: at.participanteId ?? at.ParticipanteId ?? at.idAtleta,
                              nombre: at.nombreAtleta ?? at.NombreAtleta ?? 'Atleta',
                              club: at.nombreClub ?? at.NombreClub ?? 'Agente Libre',
                          }))
                        : allRels
                              .filter((r) => Number(r.idTutor ?? r.IdTutor) === Number(tutorId))
                              .map((r) => ({
                                  id: r.participanteId ?? r.ParticipanteId ?? r.idAtleta ?? r.IdAtleta,
                                  nombre: r.nombreAtleta ?? r.NombreAtleta ?? 'Atleta',
                                  club: r.nombreClub ?? r.NombreClub ?? 'Agente Libre',
                              }));

                    const tipoTutor = pickVal(t.tipoTutor, t.TipoTutor, tList.tipoTutor, tList.TipoTutor);

                    return {
                        idRelacion: rel.id ?? rel.idAtletaTutor ?? rel.IdAtletaTutor,
                        idTutor: tutorId,
                        nombre,
                        apellido,
                        nombreCompleto,
                        documento: pickVal(tPart.documento, tPart.Documento, p.documento, p.Documento, p.dni, p.Dni, tList.documento, tList.Documento, t.documento, t.Documento) || '—',
                        telefono: pickVal(tPart.telefono, tPart.Telefono, p.telefono, p.Telefono, tList.telefono, tList.Telefono, t.telefono, t.Telefono) || '—',
                        email: pickVal(tPart.email, tPart.Email, p.email, p.Email, tList.email, tList.Email, t.email, t.Email) || '—',
                        direccion: pickVal(tPart.direccion, tPart.Direccion, p.direccion, p.Direccion, tList.direccion, tList.Direccion, t.direccion, t.Direccion) || '—',
                        fechaNacimiento,
                        edad: calcEdad(fechaNacimiento),
                        tipoTutor,
                        parentescoLabel: formatParentescoValue(parentescoRaw, tipoTutor),
                        atletasRepresentados,
                    };
                });
                setTutores(await Promise.all(tutoresPromesas));
            } else {
                setTutores([]);
            }
        } catch (error) {
            console.error('Error fetching tutor info:', error);
            setTutores([]);
        } finally {
            setLoadingTutor(false);
        }
    };

    const showError = (message) => {
        setConfirmModal({
            isOpen: true,
            title: 'Error',
            message,
            type: 'danger',
            showCancel: false,
            onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
        });
    };

    const showSuccess = (message) => {
        setConfirmModal({
            isOpen: true,
            title: 'Cambio guardado',
            message,
            type: 'success',
            showCancel: false,
            onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
        });
    };

    const persistAtleta = async (overrides, fieldKey, successMessage) => {
        const base = localAthlete || athlete;
        const participanteId = getParticipanteId(base);
        if (participanteId == null) {
            throw new Error('No se pudo identificar al atleta.');
        }

        setSavingField(fieldKey);
        try {
            // Siempre obtener el AtletaDetailDto fresco del servidor antes del PUT
            // para no pisar idClub, becas ni apto médico con valores faltantes de la lista paginada.
            const freshAtleta = await api.get(`/Atleta/${participanteId}`);
            const updatedPayload = buildAtletaUpdatePayload(freshAtleta || base, overrides);
            await api.put(`/Atleta/${participanteId}`, updatedPayload);
            setLocalAthlete((prev) => ({
                ...(prev || athlete),
                idClub: updatedPayload.idClub,
                ...overrides,
                categoriaNombre: Object.prototype.hasOwnProperty.call(overrides, 'categoria')
                    ? (overrides.categoria != null ? getCategoriaLabel(overrides.categoria) : null)
                    : prev?.categoriaNombre,
            }));
            if (onRefresh) await onRefresh();
            if (successMessage) showSuccess(successMessage);
        } finally {
            setSavingField(null);
        }
    };

    const handleUpdateStatus = async (newStatus) => {
        try {
            const label = ({ 0: 'Pendiente', 1: 'Pagado', 2: 'Vencido', 3: 'Parcial' })[newStatus] || 'actualizado';
            await persistAtleta(
                { estadoPago: newStatus },
                'pago',
                `El estado de pago se actualizó a "${label}".`
            );
        } catch (error) {
            console.error('Error updating status:', error);
            showError('No se pudo actualizar el estado de pago.');
        }
    };

    const handleUpdateSeleccion = async (rawValue) => {
        const perteneceSeleccion = String(rawValue) === '1';
        const current = localAthlete || athlete;
        const resolvedCat = resolveAtletaCategoria(current);
        const categoria = resolvedCat.enumId;

        if (perteneceSeleccion && (categoria == null || Number(categoria) === 0)) {
            showError('Asigná una categoría antes de incluir al atleta en Selección Nacional.');
            return;
        }

        try {
            const catLabel = resolvedCat.displayLabel || getCategoriaLabel(categoria) || 'su categoría';
            await persistAtleta(
                { perteneceSeleccion, categoria },
                'seleccion',
                perteneceSeleccion
                    ? `El atleta ahora pertenece a Selección Nacional en la categoría ${catLabel}.`
                    : 'El atleta ya no pertenece a Selección Nacional.'
            );
        } catch (error) {
            console.error('Error updating selección:', error);
            showError('No se pudo actualizar la pertenencia a Selección Nacional.');
        }
    };

    const handleUpdateCategoria = async (rawValue) => {
        if (rawValue === '__catalog__') return;
        const categoria = rawValue === '' || rawValue == null ? null : Number(rawValue);
        const current = localAthlete || athlete;
        const perteneceSeleccion = !!(current.perteneceSeleccion ?? current.PerteneceSeleccion);

        if (perteneceSeleccion && !categoria) {
            showError('Un atleta en Selección Nacional debe tener categoría asignada.');
            return;
        }

        try {
            const catLabel = categoria ? getCategoriaLabel(categoria) : 'Sin asignar';
            await persistAtleta(
                { categoria, perteneceSeleccion },
                'categoria',
                perteneceSeleccion
                    ? `Categoría actualizada a "${catLabel}". El atleta figura en Selección Nacional en esa categoría.`
                    : `Categoría actualizada a "${catLabel}".`
            );
        } catch (error) {
            console.error('Error updating categoría:', error);
            showError('No se pudo actualizar la categoría.');
        }
    };

    const handleUnlinkTutor = (idRelacion, idTutor) => {
        setConfirmModal({
            isOpen: true,
            title: 'Desvincular Tutor',
            message: '¿Estás seguro de desvincular este tutor del atleta?',
            type: 'danger',
            onConfirm: () => executeUnlink(idRelacion, idTutor),
        });
    };

    const executeUnlink = async (idRelacion, idTutor) => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
            if (idRelacion) {
                await api.delete(`/AtletaTutor/${idRelacion}`);
            } else {
                await api.delete(`/AtletaTutor/${athlete.idPersona}/${idTutor}`);
            }
            fetchTutorInfo();
            if (onRefresh) onRefresh();
        } catch (error) {
            console.error('Error unlinking tutor:', error);
            showError('No se pudo desvincular el tutor.');
        }
    };

    const loadDocuments = async () => {
        try {
            const docs = await api.get(`/Documentacion/persona/${athlete.idPersona}`);
            setExistingDocuments(docs || []);
        } catch (error) {
            console.error('Error cargando documentos:', error);
        }
    };

    const participanteId = athlete?.idPersona ?? athlete?.participanteId;

    const handleAprobarFichaje = async () => {
        if (!participanteId) return;
        setFichajeLoading(true);
        try {
            const result = await FichajeService.aprobar(participanteId);
            setLocalAthlete((prev) => (prev ? { ...prev, estadoFichaje: 2 } : prev));
            if (onRefresh) onRefresh();
            const faltantes = result?.docsFaltantes || result?.DocsFaltantes || [];
            setConfirmModal({
                isOpen: true,
                title: 'Alta aprobada',
                message: result?.message
                    || (faltantes.length
                        ? `El fichaje quedó aprobado. Faltan para habilitación: ${faltantes.join(', ')}.`
                        : 'El fichaje del atleta quedó aprobado.'),
                type: faltantes.length ? 'warning' : 'success',
                showCancel: false,
                onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
            });
        } catch (error) {
            const body = error?.body || {};
            const faltantes = body.docsFaltantes || body.DocsFaltantes || [];
            setConfirmModal({
                isOpen: true,
                title: 'No se pudo aprobar',
                message: faltantes.length
                    ? `${error.message || body.error || 'No se pudo aprobar.'} Falta: ${faltantes.join(', ')}.`
                    : (error.message || body.error || 'No se pudo aprobar el alta.'),
                type: 'danger',
                showCancel: false,
                onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
            });
        } finally {
            setFichajeLoading(false);
        }
    };

    const submitFichajeMotivo = async () => {
        if (!participanteId || !fichajeMotivoModal || !motivoFichaje.trim()) {
            notify.warning('Indicá un motivo.');
            return;
        }
        setFichajeLoading(true);
        try {
            if (fichajeMotivoModal === 'observar') {
                await FichajeService.observar(participanteId, motivoFichaje.trim());
                setLocalAthlete((prev) => (prev ? { ...prev, estadoFichaje: 1 } : prev));
            } else {
                await FichajeService.rechazar(participanteId, motivoFichaje.trim());
                setLocalAthlete((prev) => (prev ? { ...prev, estadoFichaje: 3 } : prev));
            }
            setFichajeMotivoModal(null);
            setMotivoFichaje('');
            if (onRefresh) onRefresh();
        } catch (error) {
            notify.error(error.message || 'No se pudo completar la acción.');
        } finally {
            setFichajeLoading(false);
        }
    };

    if (!athlete) return null;

    const view = localAthlete || athlete;
    const perteneceSeleccion = !!(view.perteneceSeleccion ?? view.PerteneceSeleccion);
    const resolvedCategoria = resolveAtletaCategoria(view);
    const categoriaSelectValue = resolvedCategoria.isCatalogOnly
        ? '__catalog__'
        : (resolvedCategoria.enumId != null ? String(resolvedCategoria.enumId) : '');
    const resolvedPid = getParticipanteId(athlete);
    const superAdminMatch = returnPath.match(/^\/superadmin\/federacion\/([^/]+)/);
    const editAthletePath = superAdminMatch
        ? `/superadmin/federacion/${superAdminMatch[1]}/atletas/editar/${resolvedPid}`
        : returnPath.startsWith('/club')
            ? `/club/atletas/editar/${resolvedPid}`
            : `/dashboard/atletas/editar/${resolvedPid}`;
    const fechaNacimientoResolved =
        view.fechaNacimiento ??
        view.FechaNacimiento ??
        view.participante?.fechaNacimiento ??
        view.Participante?.FechaNacimiento ??
        view.persona?.fechaNacimiento ??
        null;
    const rawEdad = view.edad ?? view.Edad;
    const parsedEdad =
        rawEdad != null && rawEdad !== '' && Number.isFinite(Number(rawEdad))
            ? Number(rawEdad)
            : calcEdad(fechaNacimientoResolved);
    const edadNum = parsedEdad != null ? Number(parsedEdad) : NaN;
    const hasEdad = Number.isFinite(edadNum) && edadNum >= 0 && edadNum <= 120;
    const esMenor = hasEdad && edadNum < 18;
    const estadoFichaje = Number(view.estadoFichaje ?? view.EstadoFichaje ?? 0);
    const dadoDeBaja = Boolean(view.dadoDeBaja ?? view.DadoDeBaja) || estadoFichaje === 4;
    const esDelegado = Boolean(view.esDelegado ?? view.EsDelegado);
    const esTutor = Boolean(view.esTutor ?? view.EsTutor);
    const esEntrenador = Boolean(view.esEntrenador ?? view.EsEntrenador);
    const puedeDejarDeSerAtleta = (esDelegado || esTutor || esEntrenador) && !dadoDeBaja;
    const rolesOtrosTexto = formatSecondaryRolesLabel({ esDelegado, esTutor, esEntrenador });
    const puedeRevisarFichaje = estadoFichaje === 0 || estadoFichaje === 1;

    const pNested = view.participante ?? view.Participante ?? view.persona ?? view.Persona ?? {};
    const cleanText = (...vals) => {
        for (const v of vals) {
            if (v != null && String(v).trim() !== '' && String(v).trim() !== '-') {
                return String(v).trim();
            }
        }
        return '—';
    };
    const emailDisplay = cleanText(view.email, view.Email, pNested.email, pNested.Email);
    const telefonoDisplay = cleanText(view.telefono, view.Telefono, pNested.telefono, pNested.Telefono);
    const direccionDisplay = cleanText(view.direccion, view.Direccion, pNested.direccion, pNested.Direccion);
    const textoMientrasCarga = (valor) => (valor === '—' && cargandoDetalle ? 'Cargando...' : valor);
    const sexoIdResolved = view.sexoId ?? view.SexoId ?? pNested.sexoId ?? pNested.SexoId ?? null;
    const sexoDisplayRaw = cleanText(
        view.sexoDisplay,
        view.SexoDisplay,
        pNested.sexoDisplay,
        pNested.SexoDisplay
    );
    const sexoDisplay =
        sexoDisplayRaw !== '—' && !sexoDisplayRaw.includes('SportTrack_Sigdef')
            ? sexoDisplayRaw
            : (sexoIdResolved != null && Number(sexoIdResolved) > 0 ? getSexoLabel(Number(sexoIdResolved)) : '—');

    const estaHabilitado = Boolean(view.estaHabilitado ?? view.EstaHabilitado);
    const aptoActual = aptoDocumento.cargado ? aptoDocumento.doc : null;
    const estadoApto = aptoActual
        ? estadoAptoDesdeDocumento(aptoActual)
        : view.estadoApto ?? view.EstadoApto ?? (view.presentoAptoMedico ? 'SinVencimientoInformado' : 'Faltante');
    const fechaVencApto = aptoActual
        ? finAptoISO(aptoActual.fechaCarga)
        : view.fechaVencimientoApto ?? view.FechaVencimientoApto ?? null;
    const fechaCreacion = view.fechaCreacion ?? view.FechaCreacion ?? null;
    const motivosBloqueo = Array.isArray(view.motivosBloqueo ?? view.MotivosBloqueo)
        ? (view.motivosBloqueo ?? view.MotivosBloqueo)
        : [];
    const becadoEnard = Boolean(view.becadoEnard ?? view.BecadoEnard);
    const becadoSdn = Boolean(view.becadoSdn ?? view.BecadoSdn);
    const montoBeca = Number(view.montoBeca ?? view.MontoBeca ?? 0);
    const becasActivas = [
        becadoEnard ? nombreBeca1 : null,
        becadoSdn ? nombreBeca2 : null,
    ].filter(Boolean);
    const becaDisplay =
        becasActivas.length > 0 || montoBeca > 0
            ? `${becasActivas.length > 0 ? becasActivas.join(' / ') : 'Beca'}${montoBeca > 0 ? ` — $${montoBeca.toLocaleString('es-AR')}` : ''}`
            : 'Sin beca';

    const handleDejarDeSerAtletaClick = () => {
        if (!participanteId) return;
        setConfirmModal({
            isOpen: true,
            title: 'Dejar de ser atleta',
            message: `¿Confirmás que esta persona deje de ser atleta? Seguirá activa como ${rolesOtrosTexto}. Si está inscripta en un evento que aún no se realizó, la solicitud será rechazada. Si participó en eventos pasados, quedará marcada como "Dado de baja" para conservar su historial; de lo contrario, dejará de aparecer en la grilla de atletas.`,
            type: 'warning',
            showCancel: true,
            onConfirm: executeDejarDeSerAtleta,
        });
    };

    const executeDejarDeSerAtleta = async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setBajaRolLoading(true);
        try {
            const res = await api.post(`/Atleta/${participanteId}/dejar-de-ser-atleta`, {});
            if (onRefresh) await onRefresh();
            setConfirmModal({
                isOpen: true,
                title: 'Rol de atleta actualizado',
                message: res?.message || 'Se actualizó el perfil de atleta correctamente.',
                type: 'success',
                showCancel: false,
                onConfirm: () => {
                    setConfirmModal((prev) => ({ ...prev, isOpen: false }));
                    onClose();
                },
            });
        } catch (error) {
            const body = error?.body || {};
            const msg = body.error || error?.message || 'No se pudo procesar la baja del rol de atleta.';
            setConfirmModal({
                isOpen: true,
                title: 'No se puede dar de baja',
                message: msg,
                type: 'danger',
                showCancel: false,
                onConfirm: () => setConfirmModal((prev) => ({ ...prev, isOpen: false })),
            });
        } finally {
            setBajaRolLoading(false);
        }
    };

    const handleAssignSuccess = () => {
        fetchTutorInfo();
        if (onRefresh) onRefresh();
    };

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={onClose}
                title="Detalle del Atleta"
                size="large"
                footer={
                    <div className="atleta-ficha-footer-actions">
                        <Button variant="secondary" onClick={onClose}>Cerrar</Button>

                        {puedeDejarDeSerAtleta && (
                            <Button
                                variant="danger"
                                onClick={handleDejarDeSerAtletaClick}
                                disabled={bajaRolLoading}
                                isLoading={bajaRolLoading}
                                icon={UserX}
                            >
                                Dejar de ser atleta
                            </Button>
                        )}

                        {esMenor && (
                            <Button
                                variant="primary"
                                onClick={() => setShowAssignTutorModal(true)}
                                icon={Plus}
                            >
                                {tutores.length > 0 ? 'Agregar otro Tutor' : 'Asignar Tutor'}
                            </Button>
                        )}

                        <Button
                            variant="primary"
                            onClick={() => {
                                onClose();
                                navigate(editAthletePath, {
                                    state: { returnPath },
                                });
                            }}
                            icon={Edit}
                        >
                            Editar Atleta
                        </Button>
                    </div>
                }
            >
                <div id="modal-content-export" className="atleta-ficha">
                    <div className="atleta-ficha-header">
                        <h2>
                            <FileText size={18} /> Ficha del Atleta
                        </h2>
                        <p>SIGDEF - Sistema de Gestión Deportiva</p>
                    </div>

                    {dadoDeBaja && (
                        <div
                            style={{
                                gridColumn: '1 / -1',
                                padding: '0.65rem 0.9rem',
                                borderRadius: '8px',
                                background: 'rgba(239, 68, 68, 0.12)',
                                border: '1px solid rgba(239, 68, 68, 0.35)',
                                color: '#fca5a5',
                                fontSize: '0.84rem',
                            }}
                        >
                            <strong>Atleta dado de baja:</strong> ya no figura como atleta activo y se conserva solo por su historial en eventos pasados.
                            {rolesOtrosTexto ? ` Sigue activo como ${rolesOtrosTexto}.` : ''}
                        </div>
                    )}

                    <div className="atleta-ficha-section-title first">Datos Personales y Contacto</div>

                    <div>
                        <label className="detail-label">Nombre Completo</label>
                        <div className="detail-value">
                            {view.nombrePersona || `${view.nombre || ''} ${view.apellido || ''}`.trim() || '—'}
                        </div>
                    </div>
                    <div>
                        <label className="detail-label">Documento</label>
                        <div className="detail-value">{view.documento || view.Documento || '—'}</div>
                    </div>
                    <div>
                        <label className="detail-label">Fecha de Nacimiento</label>
                        <div className="detail-value">
                            {formatDateNoShift(fechaNacimientoResolved)}
                            {hasEdad ? ` (${edadNum} años)` : ''}
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Sexo</label>
                        <div className="detail-value">{textoMientrasCarga(sexoDisplay)}</div>
                    </div>
                    <div>
                        <label className="detail-label">Email</label>
                        <div className="detail-value">{textoMientrasCarga(emailDisplay)}</div>
                    </div>
                    <div>
                        <label className="detail-label">Teléfono</label>
                        <div className="detail-value">{textoMientrasCarga(telefonoDisplay)}</div>
                    </div>

                    <div className="atleta-ficha-span-2">
                        <label className="detail-label">Dirección</label>
                        <div className="detail-value">{textoMientrasCarga(direccionDisplay)}</div>
                    </div>
                    <div>
                        <label className="detail-label">Fecha de Alta</label>
                        <div className="detail-value">
                            {formatDateNoShift(fechaCreacion)}
                        </div>
                    </div>

                    <div className="atleta-ficha-section-title">Datos Deportivos y Estado</div>

                    <div>
                        <label className="detail-label">Club</label>
                        <div className="detail-value">{view.nombreClub || 'Agente Libre'}</div>
                    </div>

                    <div>
                        <label className="detail-label">Categoría</label>
                        <div className="detail-value">
                            <select
                                value={categoriaSelectValue}
                                onChange={(e) => handleUpdateCategoria(e.target.value)}
                                disabled={savingField === 'categoria'}
                                className="badge badge-secondary"
                                style={selectBadgeStyle}
                                title={perteneceSeleccion ? 'Categoría en la que integra Selección Nacional' : 'Categoría del atleta'}
                            >
                                <option value="" style={{ backgroundColor: '#4b5563', color: 'white' }}>Sin asignar</option>
                                {resolvedCategoria.isCatalogOnly && resolvedCategoria.displayLabel && (
                                    <option value="__catalog__" style={{ backgroundColor: '#4b5563', color: 'white' }}>
                                        {resolvedCategoria.displayLabel}
                                    </option>
                                )}
                                {Object.entries(CATEGORIA_MAP).map(([id, label]) => (
                                    <option key={id} value={id} style={{ backgroundColor: '#4b5563', color: 'white' }}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                            {perteneceSeleccion && (
                                <div className="detail-hint">
                                    En Selección Nacional figura en {resolvedCategoria.displayLabel || getCategoriaLabel(resolvedCategoria.enumId) || 'su categoría'}
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Selección Nacional</label>
                        <div className="detail-value">
                            <select
                                value={perteneceSeleccion ? '1' : '0'}
                                onChange={(e) => handleUpdateSeleccion(e.target.value)}
                                disabled={savingField === 'seleccion'}
                                className={`badge ${perteneceSeleccion ? 'badge-success' : 'badge-secondary'}`}
                                style={selectBadgeStyle}
                            >
                                <option value="0" style={{ backgroundColor: '#4b5563', color: 'white' }}>No</option>
                                <option value="1" style={{ backgroundColor: '#059669', color: 'white' }}>Sí</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Estado de Pago</label>
                        <div className="detail-value">
                            <select
                                value={view.estadoPago ?? 0}
                                onChange={(e) => handleUpdateStatus(parseInt(e.target.value, 10))}
                                disabled={savingField === 'pago'}
                                className={`badge badge-${getEstadoPagoColor(view.estadoPago)}`}
                                style={selectBadgeStyle}
                            >
                                <option value={0} style={{ backgroundColor: '#4b5563', color: 'white' }}>Pendiente</option>
                                <option value={1} style={{ backgroundColor: '#059669', color: 'white' }}>Pagado</option>
                                <option value={2} style={{ backgroundColor: '#dc2626', color: 'white' }}>Vencido</option>
                                <option value={3} style={{ backgroundColor: '#d97706', color: 'white' }}>Parcial</option>
                            </select>
                            {(view.fechaInicioAfiliacion || view.fechaVencimientoAfiliacion) && (
                                <div className="detail-hint">
                                    {view.fechaInicioAfiliacion && <>Inicio: {formatCarga(view.fechaInicioAfiliacion)}</>}
                                    {view.fechaInicioAfiliacion && view.fechaVencimientoAfiliacion && ' · '}
                                    {view.fechaVencimientoAfiliacion && <>Fin de vigencia: {formatDia(view.fechaVencimientoAfiliacion)}</>}
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Estado de alta (fichaje)</label>
                        <div className="detail-value" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <span className={`badge badge-${getEstadoFichajeColor(estadoFichaje)}`}>
                                {getEstadoFichajeLabel(estadoFichaje)}
                            </span>
                            {puedeRevisarFichaje && (
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                    <Button size="sm" disabled={fichajeLoading} onClick={handleAprobarFichaje} icon={CheckCircle2}>
                                        Aprobar alta
                                    </Button>
                                    <Button size="sm" variant="secondary" disabled={fichajeLoading} onClick={() => { setMotivoFichaje(''); setFichajeMotivoModal('observar'); }} icon={AlertCircle}>
                                        Observar
                                    </Button>
                                    <Button size="sm" variant="ghost" disabled={fichajeLoading} onClick={() => { setMotivoFichaje(''); setFichajeMotivoModal('rechazar'); }} icon={XCircle}>
                                        Rechazar
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Habilitación</label>
                        <div className="detail-value">
                            <span className={`badge badge-${estaHabilitado ? 'success' : 'secondary'}`}>
                                {estaHabilitado ? 'Habilitado' : 'No habilitado'}
                            </span>
                            {!estaHabilitado && motivosBloqueo.length > 0 && (
                                <div className="detail-hint">{motivosBloqueo.join(' · ')}</div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Apto Médico</label>
                        <div className="detail-value">
                            <span className={`badge badge-${getEstadoAptoColor(estadoApto)}`}>
                                {getEstadoAptoLabel(estadoApto)}
                            </span>
                            {fechaVencApto && (
                                <div className="detail-hint">
                                    Vence: {formatDateNoShift(fechaVencApto)}
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="detail-label">Becas</label>
                        <div className="detail-value">{becaDisplay}</div>
                    </div>

                    <div>
                        <label className="detail-label">Roles en el Sistema</label>
                        <div className="detail-value">
                            {rolesOtrosTexto ? `Atleta · ${rolesOtrosTexto}` : 'Atleta'}
                        </div>
                    </div>

                    {(esMenor || tutores.length > 0) && (
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="detail-label">Tutor(es) Responsables</label>
                            <div className="detail-value" style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                                {loadingTutor ? (
                                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Cargando...</span>
                                ) : tutores.length > 0 ? (
                                    tutores.map((t, idx) => (
                                        <div
                                            key={t.idTutor ?? idx}
                                            role="button"
                                            tabIndex={0}
                                            className="atleta-tutor-card"
                                            onClick={() => setSelectedTutorDetail(t)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setSelectedTutorDetail(t);
                                                }
                                            }}
                                        >
                                            <div className="atleta-tutor-card-info">
                                                <span className="atleta-tutor-card-name">
                                                    {t.nombreCompleto || `${t.nombre} ${t.apellido}`.trim()}
                                                </span>
                                                <span className="atleta-tutor-card-meta">
                                                    {t.parentescoLabel && t.parentescoLabel !== '—' ? `${t.parentescoLabel} · ` : ''}
                                                    DNI: {t.documento} | Tel: {t.telefono}
                                                </span>
                                            </div>
                                            <div className="atleta-tutor-card-actions">
                                                <span className="atleta-tutor-card-link">Ver detalle →</span>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-danger"
                                                    title="Desvincular tutor"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleUnlinkTutor(t.idRelacion, t.idTutor);
                                                    }}
                                                    style={{ padding: '2px' }}
                                                >
                                                    <XCircle size={14} />
                                                </Button>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div
                                        style={{
                                            padding: '0.3rem 0.6rem',
                                            backgroundColor: 'var(--warning-light)',
                                            color: 'var(--warning)',
                                            borderRadius: '4px',
                                            fontSize: '0.75rem',
                                            fontWeight: 500,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                        }}
                                    >
                                        ⚠️ Sin tutor asignado
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="atleta-ficha-section-title">Ficha Médica</div>
                    {isOpen && (
                        <FichaMedicaAtleta
                            key={resolvedPid}
                            personId={resolvedPid}
                            athlete={view}
                            onLoaded={(doc) => {
                                setAptoDocumento({ cargado: true, doc });
                                api.get(`/Atleta/${resolvedPid}`, { silentErrors: true, skipAudit: true })
                                    .then((detail) => {
                                        if (!detail) return;
                                        setLocalAthlete((prev) => prev ? {
                                            ...prev,
                                            estadoApto: detail.estadoApto ?? detail.EstadoApto ?? prev.estadoApto,
                                            presentoAptoMedico: detail.presentoAptoMedico ?? detail.PresentoAptoMedico ?? prev.presentoAptoMedico,
                                            fechaAptoMedico: detail.fechaAptoMedico ?? detail.FechaAptoMedico ?? null,
                                            fechaVencimientoApto: detail.fechaVencimientoApto ?? detail.FechaVencimientoApto ?? null,
                                            estaHabilitado: detail.estaHabilitado ?? detail.EstaHabilitado ?? prev.estaHabilitado,
                                            motivosBloqueo: detail.motivosBloqueo ?? detail.MotivosBloqueo ?? prev.motivosBloqueo,
                                        } : prev);
                                    })
                                    .catch(() => {});
                            }}
                        />
                    )}

                    <div className="atleta-ficha-docs">
                        <label className="detail-label" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <FileText size={14} /> Documentación del Atleta
                        </label>
                        <div className="atleta-ficha-docs-actions">
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={Eye}
                                onClick={() => setShowViewerModal(true)}
                            >
                                Ver / Gestionar
                            </Button>
                            <Button
                                variant="primary"
                                size="sm"
                                icon={Plus}
                                onClick={() => {
                                    loadDocuments();
                                    setShowUploadModal(true);
                                }}
                            >
                                Subir Nueva
                            </Button>
                        </div>
                    </div>
                </div>
            </Modal>

            {showUploadModal && (
                <DocumentUploadModal
                    isOpen={showUploadModal}
                    onClose={() => setShowUploadModal(false)}
                    onSuccess={() => {
                        if (onRefresh) onRefresh();
                        loadDocuments();
                    }}
                    personName={athlete.nombrePersona || `${athlete.nombre} ${athlete.apellido}`}
                    personId={athlete.idPersona ?? resolvedPid}
                    existingDocuments={existingDocuments}
                />
            )}

            {showViewerModal && (
                <DocumentViewerModal
                    isOpen={showViewerModal}
                    onClose={() => setShowViewerModal(false)}
                    personName={athlete.nombrePersona || `${athlete.nombre} ${athlete.apellido}`}
                    personDocumento={athlete.documento || athlete.dni}
                    personId={athlete.idPersona}
                />
            )}

            {showAssignTutorModal && (
                <AssignTutorModal
                    isOpen={showAssignTutorModal}
                    onClose={() => setShowAssignTutorModal(false)}
                    athlete={athlete}
                    onSuccess={handleAssignSuccess}
                />
            )}

            {selectedTutorDetail && (
                <Modal
                    isOpen={!!selectedTutorDetail}
                    onClose={() => setSelectedTutorDetail(null)}
                    title="Detalles del Tutor"
                    size="medium"
                    footer={
                        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', width: '100%' }}>
                            <Button variant="secondary" onClick={() => setSelectedTutorDetail(null)}>
                                Cerrar
                            </Button>
                            <Button
                                variant="primary"
                                icon={Edit}
                                onClick={() => {
                                    const tutorId = selectedTutorDetail.idTutor;
                                    const editTutorPath = superAdminMatch
                                        ? `/superadmin/federacion/${superAdminMatch[1]}/tutores/${tutorId}/edit`
                                        : returnPath.startsWith('/club')
                                            ? `/club/tutores/editar/${tutorId}`
                                            : `/dashboard/tutores/${tutorId}/edit`;
                                    setSelectedTutorDetail(null);
                                    onClose();
                                    navigate(editTutorPath, { state: { returnPath } });
                                }}
                            >
                                Editar Tutor
                            </Button>
                        </div>
                    }
                >
                    <div className="atleta-tutor-detail-grid">
                        <div>
                            <label className="detail-label">Nombre Completo</label>
                            <div className="detail-value">
                                {selectedTutorDetail.nombreCompleto || `${selectedTutorDetail.nombre} ${selectedTutorDetail.apellido}`.trim() || '—'}
                            </div>
                        </div>
                        <div>
                            <label className="detail-label">DNI</label>
                            <div className="detail-value">{selectedTutorDetail.documento || '—'}</div>
                        </div>
                        <div>
                            <label className="detail-label">Parentesco</label>
                            <div className="detail-value">
                                {selectedTutorDetail.parentescoLabel || '—'}
                            </div>
                        </div>
                        <div>
                            <label className="detail-label">Fecha de Nacimiento</label>
                            <div className="detail-value">
                                {formatDateNoShift(selectedTutorDetail.fechaNacimiento)}
                                {selectedTutorDetail.edad != null ? ` (${selectedTutorDetail.edad} años)` : ''}
                            </div>
                        </div>
                        <div>
                            <label className="detail-label">Teléfono</label>
                            <div className="detail-value">{selectedTutorDetail.telefono || '—'}</div>
                        </div>
                        <div>
                            <label className="detail-label">Email</label>
                            <div className="detail-value">{selectedTutorDetail.email || '—'}</div>
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label className="detail-label">Dirección</label>
                            <div className="detail-value">{selectedTutorDetail.direccion || '—'}</div>
                        </div>
                        {Array.isArray(selectedTutorDetail.atletasRepresentados) && selectedTutorDetail.atletasRepresentados.length > 0 && (
                            <div style={{ gridColumn: '1 / -1' }}>
                                <label className="detail-label">Atletas Representados</label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.25rem' }}>
                                    {selectedTutorDetail.atletasRepresentados.map((at, idx) => (
                                        <div
                                            key={at.id ?? idx}
                                            style={{
                                                padding: '0.45rem 0.7rem',
                                                borderRadius: '8px',
                                                border: '1px solid var(--surface-border, var(--border-color))',
                                                background: 'var(--surface-subtle, rgba(255, 255, 255, 0.03))',
                                                fontSize: '0.84rem',
                                            }}
                                        >
                                            <strong>{at.nombre}</strong>
                                            <span style={{ color: 'var(--text-secondary)', marginLeft: '0.5rem', fontSize: '0.78rem' }}>
                                                Club: {at.club}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </Modal>
            )}

            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                type={confirmModal.type}
                confirmText={confirmModal.showCancel === false ? 'Aceptar' : 'Confirmar'}
                showCancel={confirmModal.showCancel !== false}
                onConfirm={confirmModal.onConfirm}
                onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
            />

            {fichajeMotivoModal && (
                <Modal
                    isOpen={!!fichajeMotivoModal}
                    onClose={() => !fichajeLoading && setFichajeMotivoModal(null)}
                    title={fichajeMotivoModal === 'observar' ? 'Observar alta' : 'Rechazar alta'}
                    size="small"
                    footer={
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <Button variant="ghost" onClick={() => setFichajeMotivoModal(null)} disabled={fichajeLoading}>Cancelar</Button>
                            <Button onClick={submitFichajeMotivo} disabled={fichajeLoading}>Confirmar</Button>
                        </div>
                    }
                >
                    <p style={{ marginTop: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                        El motivo queda visible para el club.
                    </p>
                    <textarea
                        className="form-input"
                        rows={4}
                        value={motivoFichaje}
                        onChange={(e) => setMotivoFichaje(e.target.value)}
                        placeholder="Motivo..."
                        style={{ width: '100%' }}
                    />
                </Modal>
            )}
        </>
    );
};

export default AtletaDetailModal;
