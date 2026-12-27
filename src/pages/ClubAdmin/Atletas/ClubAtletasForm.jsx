import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { api } from '../../../services/api';
import { trackFormOutcome } from '../../../services/auditClient';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import { ArrowLeft, Save, CheckCircle, XCircle, Loader2, AlertCircle, UserX } from 'lucide-react';
import { CATEGORIA_MAP, PARENTESCO_MAP, getEstadoPagoLabel, getEstadoPagoColor } from '../../../utils/enums';
import { getCategoryByAge } from '../../../utils/categoryConfig';
import { validateRequiredFields, mapApiFieldErrorsWithTutor } from '../../../utils/formFieldErrors';
import useFormFieldErrors from '../../../hooks/useFormFieldErrors';
import useDocumentoCheck from '../../../hooks/useDocumentoCheck';
import useFederacionConfig from '../../../hooks/useFederacionConfig';
import FieldError from '../../../components/forms/FieldError';
import FormErrorsBanner from '../../../components/forms/FormErrorsBanner';
import AtletaPendingPhotos, {
    emptyAtletaPendingPhotos,
    uploadPendingAtletaPhotos,
    formatPhotosUploadNote,
} from '../../../components/forms/AtletaPendingPhotos';
import { getParticipanteId, resolveAtletaSecondaryRoles, formatSecondaryRolesLabel } from '../../../utils/atletaUtils';
import { toUserFacingErrorMessage } from '../../../utils/friendlyError';
import { getClubId } from '../../../utils/apiHelpers';
import './ClubAtletas.css';
import '../../../styles/CompactForm.css';

const FIELD_LABELS = {
    nombre: 'Nombre',
    apellido: 'Apellido',
    documento: 'Documento',
    fechaNacimiento: 'Fecha de nacimiento',
    sexo: 'Sexo',
    email: 'Email',
    telefono: 'Teléfono',
    direccion: 'Dirección',
    categoria: 'Categoría',
    estadoPago: 'Estado de pago',
    montoBeca: 'Monto de beca',
    tutorDocumento: 'Documento del tutor',
    tutorNombre: 'Nombre del tutor',
    tutorApellido: 'Apellido del tutor',
    tutorParentesco: 'Parentesco',
    tutorTelefono: 'Teléfono del tutor',
    tutorEmail: 'Email del tutor',
};

const ClubAtletasForm = () => {
    const { id } = useParams();
    const { user } = useAuth();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [esMenor, setEsMenor] = useState(false);

    const [formData, setFormData] = useState({
        nombre: '',
        apellido: '',
        documento: '',
        fechaNacimiento: '',
        email: '',
        telefono: '',
        direccion: '',
        categoria: 0,
        becadoEnard: false,
        becadoSdn: false,
        montoBeca: 0,
        presentoAptoMedico: false,
        fechaAptoMedico: '',
        fechaVencimientoApto: '',
        estadoPago: 0,
        perteneceSeleccion: false,
        sexo: 1, // Default Masculino or force user to select
    });

    const [tutorData, setTutorData] = useState({
        documento: '',
        nombre: '',
        apellido: '',
        telefono: '',
        email: '',
        parentesco: 0,
        existe: false,
        idPersona: null,
    });

    const [pendingPhotos, setPendingPhotos] = useState(emptyAtletaPendingPhotos);
    const [atletaRolesMeta, setAtletaRolesMeta] = useState({ esDelegado: false, esTutor: false, esEntrenador: false, dadoDeBaja: false });
    const [showDejarAtletaModal, setShowDejarAtletaModal] = useState(false);
    const [bajandoRolAtleta, setBajandoRolAtleta] = useState(false);

    const [modalConfig, setModalConfig] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'info',
        shouldNavigate: false
    });

    const {
        fieldErrors,
        clearFieldError,
        clearFieldErrors,
        applyErrors,
        hasFieldErrors,
    } = useFormFieldErrors(FIELD_LABELS);

    const docCheck = useDocumentoCheck(formData.documento, {
        excludeId: id || null,
    });
    const { labelBecado1, labelBecado2 } = useFederacionConfig();

    const handleModalClose = () => {
        const shouldNav = modalConfig.shouldNavigate;
        setModalConfig((prev) => ({ ...prev, isOpen: false, shouldNavigate: false }));
        if (shouldNav) {
            navigate('/club/atletas');
        }
    };

    useEffect(() => {
        if (id) loadAtleta();
    }, [id]);

    useEffect(() => {
        if (formData.fechaNacimiento) {
            const edad = calcularEdad(formData.fechaNacimiento);
            setEsMenor(edad < 18);

            // Solo auto-asignar categoría en altas nuevas para no pisar la categoría al editar
            if (!id) {
                const autoCategory = getCategoryByAge(edad);
                setFormData(prev => ({ ...prev, categoria: autoCategory }));
            }
        }
    }, [formData.fechaNacimiento, id]);

    const calcularEdad = (fechaNacimiento) => {
        const hoy = new Date();
        const nacimiento = new Date(fechaNacimiento);
        let edad = hoy.getFullYear() - nacimiento.getFullYear();
        const mes = hoy.getMonth() - nacimiento.getMonth();
        if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) edad--;
        return edad;
    };

    const loadAtleta = async () => {
        try {
            const [data, personaRes] = await Promise.all([
                api.get(`/Atleta/${id}`),
                api.get(`/Persona/${id}`).catch(() => null),
            ]);

            const nested =
                data.participante ||
                data.Participante ||
                data.persona ||
                data.Persona ||
                {};
            const persona = personaRes || nested;
            const athleteId =
                data.idPersona ||
                data.IdPersona ||
                data.participanteId ||
                data.ParticipanteId ||
                parseInt(id, 10);

            const pick = (...vals) => {
                for (const v of vals) {
                    if (v != null && String(v).trim() !== '') return v;
                }
                return '';
            };

            const fecha =
                persona.fechaNacimiento ||
                persona.FechaNacimiento ||
                nested.fechaNacimiento ||
                nested.FechaNacimiento ||
                '';

            const sexoRaw =
                persona.sexoId ??
                persona.SexoId ??
                persona.sexo ??
                persona.Sexo ??
                nested.sexoId ??
                nested.Sexo ??
                1;
            const sexo =
                typeof sexoRaw === 'object'
                    ? sexoRaw.id ?? sexoRaw.Id ?? 1
                    : sexoRaw;

            setFormData({
                nombre: pick(persona.nombre, persona.Nombre, nested.nombre, nested.Nombre),
                apellido: pick(
                    persona.apellido,
                    persona.Apellido,
                    nested.apellido,
                    nested.Apellido
                ),
                documento: pick(
                    persona.documento,
                    persona.Documento,
                    persona.dni,
                    persona.Dni,
                    nested.documento,
                    nested.Documento
                ),
                fechaNacimiento: fecha ? String(fecha).split('T')[0] : '',
                email: pick(persona.email, persona.Email, nested.email, nested.Email),
                telefono: pick(
                    persona.telefono,
                    persona.Telefono,
                    nested.telefono,
                    nested.Telefono
                ),
                direccion: pick(
                    persona.direccion,
                    persona.Direccion,
                    nested.direccion,
                    nested.Direccion
                ),
                categoria: data.categoria ?? data.Categoria ?? 0,
                becadoEnard: data.becadoEnard ?? data.BecadoEnard ?? false,
                becadoSdn: data.becadoSdn ?? data.BecadoSdn ?? false,
                montoBeca: data.montoBeca ?? data.MontoBeca ?? 0,
                presentoAptoMedico: data.presentoAptoMedico ?? data.PresentoAptoMedico ?? false,
                fechaAptoMedico: (data.fechaAptoMedico ?? data.FechaAptoMedico)
                    ? String(data.fechaAptoMedico ?? data.FechaAptoMedico).slice(0, 10)
                    : '',
                fechaVencimientoApto: (data.fechaVencimientoApto ?? data.FechaVencimientoApto)
                    ? String(data.fechaVencimientoApto ?? data.FechaVencimientoApto).slice(0, 10)
                    : '',
                estadoPago: data.estadoPago ?? data.EstadoPago ?? 0,
                perteneceSeleccion: data.perteneceSeleccion ?? data.PerteneceSeleccion ?? false,
                sexo: sexo || 1,
            });
            const docResolved = pick(
                persona.documento,
                persona.Documento,
                persona.dni,
                persona.Dni,
                nested.documento,
                nested.Documento
            );
            const rolesMeta = await resolveAtletaSecondaryRoles(api, {
                id: athleteId,
                documento: docResolved,
                data,
            });
            setAtletaRolesMeta(rolesMeta);

            if (athleteId) {
                try {
                    const relaciones = await api.get('/AtletaTutor');
                    const relacion = (Array.isArray(relaciones) ? relaciones : []).find((r) => {
                        const relAtletaId = Number(
                            r.idAtleta ?? r.IdAtleta ?? r.participanteId ?? r.ParticipanteId
                        );
                        return relAtletaId === Number(athleteId);
                    });

                    if (relacion) {
                        try {
                            const idTutor = relacion.idTutor ?? relacion.IdTutor;
                            const personaTutor = await api.get(`/Persona/${idTutor}`);

                            setTutorData({
                                documento:
                                    personaTutor.documento ||
                                    personaTutor.Documento ||
                                    '',
                                nombre: personaTutor.nombre || personaTutor.Nombre || '',
                                apellido:
                                    personaTutor.apellido || personaTutor.Apellido || '',
                                telefono:
                                    personaTutor.telefono || personaTutor.Telefono || '',
                                email: personaTutor.email || personaTutor.Email || '',
                                parentesco:
                                    relacion.parentesco ?? relacion.Parentesco ?? 0,
                                existe: true,
                                idPersona: idTutor,
                            });
                        } catch (detailError) {
                            console.error('Error fetching tutor details inside form:', detailError);
                        }
                    }
                } catch (error) {
                    console.log('Error buscando relaciones de tutor:', error);
                }
            }
        } catch (error) {
            console.error('Error cargando atleta:', error);
            setModalConfig({
                isOpen: true,
                title: 'Error',
                message: 'Error al cargar los datos del atleta.',
                type: 'danger',
                shouldNavigate: true
            });
        }
    };

    const buscarTutor = async (documento) => {
        if (!documento || documento.length < 7) {
            setTutorData(prev => ({ ...prev, documento, nombre: '', apellido: '', telefono: '', email: '', existe: false, idPersona: null }));
            return;
        }
        try {
            const persona = await api.get(`/Persona/documento/${documento}`, { silentErrors: true });
            setTutorData({
                documento,
                nombre: persona.nombre || '',
                apellido: persona.apellido || '',
                telefono: persona.telefono || '',
                email: persona.email || '',
                parentesco: 0,
                existe: true,
                idPersona: persona.idPersona,
            });
        } catch (error) {
            setTutorData(prev => ({ ...prev, documento, nombre: '', apellido: '', telefono: '', email: '', existe: false, idPersona: null }));
        }
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox'
                ? checked
                : (name === 'categoria'
                    ? parseInt(value) || value
                    : (name === 'documento' ? value.replace(/[\s.]/g, '') : value)),
        }));
        clearFieldError(name);
    };

    const handleTutorChange = (e) => {
        const { name, value } = e.target;
        clearFieldError(`tutor${name.charAt(0).toUpperCase()}${name.slice(1)}`);
        setTutorData(prev => ({ ...prev, [name]: name === 'parentesco' ? parseInt(value) : value }));
        if (name === 'documento') {
            if (window.tutorSearchTimeout) clearTimeout(window.tutorSearchTimeout);
            window.tutorSearchTimeout = setTimeout(() => buscarTutor(value), 500);
        }
    };

    const clubId = getClubId(user);

    const handleSubmit = async (e) => {
        e.preventDefault();
        clearFieldErrors();

        const clientErrors = validateRequiredFields(formData, {
            nombre: 'El nombre es obligatorio.',
            apellido: 'El apellido es obligatorio.',
            documento: 'El documento es obligatorio.',
            fechaNacimiento: 'La fecha de nacimiento es obligatoria.',
            sexo: 'Seleccioná el sexo.',
        });
        if (esMenor) {
            Object.assign(clientErrors, validateRequiredFields(
                {
                    tutorDocumento: tutorData.documento,
                    tutorNombre: tutorData.nombre,
                    tutorApellido: tutorData.apellido,
                },
                {
                    tutorDocumento: 'El documento del tutor es obligatorio.',
                    tutorNombre: 'El nombre del tutor es obligatorio.',
                    tutorApellido: 'El apellido del tutor es obligatorio.',
                }
            ));
        }
        if (Object.keys(clientErrors).length) {
            applyErrors(clientErrors);
            trackFormOutcome({
                entity: 'Atleta',
                outcome: 'validation_error',
                errors: clientErrors,
                fieldLabels: {
                    nombre: 'Nombre',
                    apellido: 'Apellido',
                    documento: 'DNI',
                    fechaNacimiento: 'Fecha de nacimiento',
                    sexo: 'Sexo',
                    tutorDocumento: 'DNI tutor',
                    tutorNombre: 'Nombre tutor',
                    tutorApellido: 'Apellido tutor',
                },
                context: { clubId, documento: formData.documento || null, esEdicion: Boolean(id) },
                modulo: 'Atletas',
            });
            return;
        }

        const docResult = await docCheck.verifyNow(formData.documento);
        if (docResult && (docResult.status === 'duplicate' || docResult.status === 'blocked')) {
            const dupErrors = { documento: docResult.message };
            applyErrors(dupErrors);
            trackFormOutcome({
                entity: 'Atleta',
                outcome: 'validation_error',
                errors: dupErrors,
                fieldLabels: { documento: 'DNI' },
                context: { clubId, documento: formData.documento || null, esEdicion: Boolean(id) },
                modulo: 'Atletas',
            });
            return;
        }

        setLoading(true);

        trackFormOutcome({
            entity: 'Atleta',
            outcome: 'attempt',
            message: 'Club intenta guardar/cargar atleta',
            context: { documento: formData.documento || null, clubId, esEdicion: Boolean(id) },
            modulo: 'Atletas',
        });

        try {
            if (!clubId) {
                throw new Error('No se pudo determinar el club de la sesión. Cerrá sesión y volvé a ingresar.');
            }

            // Preparar el payload atómico
            const payload = {
                personaAtleta: {
                    nombre: formData.nombre,
                    apellido: formData.apellido,
                    documento: formData.documento,
                    fechaNacimiento: formData.fechaNacimiento,
                    sexoId: parseInt(formData.sexo),
                    email: formData.email || "",
                    telefono: formData.telefono || "",
                    direccion: formData.direccion || ""
                },
                datosDeportivos: {
                    participanteId: id ? parseInt(id, 10) : 0,
                    idClub: Number(clubId),
                    categoria: parseInt(formData.categoria) || 0,
                    becadoEnard: formData.becadoEnard,
                    becadoSdn: formData.becadoSdn,
                    montoBeca: parseFloat(formData.montoBeca) || 0,
                    presentoAptoMedico: formData.presentoAptoMedico,
                    estadoPago: parseInt(formData.estadoPago),
                    perteneceSeleccion: formData.perteneceSeleccion,
                    fechaAptoMedico: formData.fechaAptoMedico || null,
                    fechaVencimientoApto: formData.fechaVencimientoApto || null
                },
                esMenor: esMenor,
                tutorFederacion: esMenor && tutorData.documento ? {
                    idPersonaTutor: tutorData.idPersona,
                    personaTutor: !tutorData.existe ? {
                        nombre: tutorData.nombre,
                        apellido: tutorData.apellido,
                        documento: tutorData.documento,
                        fechaNacimiento: new Date(new Date().setFullYear(new Date().getFullYear() - 30)).toISOString(),
                        email: tutorData.email || "",
                        telefono: tutorData.telefono || "",
                        direccion: ""
                    } : null,
                    parentesco: parseInt(tutorData.parentesco)
                } : null
            };

            console.log('🚀 Enviando registro atómico:', payload);
            
            // Usamos el nuevo endpoint atómico
            const response = await api.post('/Atleta/full', payload);
            const personaId = getParticipanteId(response) ?? (id ? parseInt(id, 10) : null);

            let photosNote = '';
            if (personaId) {
                photosNote = formatPhotosUploadNote(
                    await uploadPendingAtletaPhotos(personaId, pendingPhotos)
                );
            }

            trackFormOutcome({
                entity: 'Atleta',
                outcome: 'ok',
                message: 'Atleta enviado a revisión federativa',
                context: { documento: formData.documento || null, clubId, esEdicion: Boolean(id) },
                modulo: 'Atletas',
            });
            setModalConfig({
                isOpen: true,
                title: 'Éxito',
                message: `Atleta enviado a revisión federativa. Quedará pendiente hasta que la federación lo apruebe.${photosNote}`,
                type: 'success',
                shouldNavigate: true
            });
        } catch (error) {
            console.error('Error guardando:', error);
            trackFormOutcome({
                entity: 'Atleta',
                outcome: 'error',
                message: error.message || 'Error al guardar atleta',
                context: {
                    documento: formData.documento || null,
                    clubId,
                    endpoint: error.endpoint || '/Atleta/full',
                    httpStatus: error.status ?? null,
                },
                modulo: 'Atletas',
            });
            const mapped = mapApiFieldErrorsWithTutor(error);
            if (Object.keys(mapped).length) {
                applyErrors(mapped);
            } else {
                setModalConfig({
                    isOpen: true,
                    title: 'Error al guardar',
                    message: toUserFacingErrorMessage(error, {
                        role: user?.role,
                        fallback: 'No se pudo guardar el atleta. Revisá los datos e intentá nuevamente.',
                    }),
                    type: 'danger',
                    shouldNavigate: false
                });
            }
        } finally {
            setLoading(false);
        }
    };

    const puedeDejarDeSerAtleta = Boolean(id) && (atletaRolesMeta.esDelegado || atletaRolesMeta.esTutor || atletaRolesMeta.esEntrenador) && !atletaRolesMeta.dadoDeBaja;
    const rolesOtrosTexto = formatSecondaryRolesLabel(atletaRolesMeta);

    const handleConfirmDejarAtleta = async () => {
        if (!id) return;
        setBajandoRolAtleta(true);
        try {
            const res = await api.post(`/Atleta/${id}/dejar-de-ser-atleta`, {});
            setShowDejarAtletaModal(false);
            setModalConfig({
                isOpen: true,
                title: 'Rol de atleta actualizado',
                message: res?.message || 'Se actualizó el perfil de atleta correctamente.',
                type: 'success',
                shouldNavigate: true,
            });
        } catch (error) {
            setShowDejarAtletaModal(false);
            const body = error?.body || {};
            setModalConfig({
                isOpen: true,
                title: 'No se puede dar de baja',
                message: body.error || error?.message || 'No se pudo procesar la solicitud.',
                type: 'danger',
                shouldNavigate: false,
            });
        } finally {
            setBajandoRolAtleta(false);
        }
    };

    return (
        <div className="page-container compact-form">
            <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <Button variant="ghost" size="sm" onClick={() => navigate('/club/atletas')}>
                        <ArrowLeft size={18} />
                    </Button>
                    <h2 className="page-title">{id ? 'Editar Atleta' : 'Nuevo Atleta'}</h2>
                </div>
                {puedeDejarDeSerAtleta && (
                    <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        icon={UserX}
                        onClick={() => setShowDejarAtletaModal(true)}
                    >
                        Dejar de ser atleta
                    </Button>
                )}
            </div>
            {id && atletaRolesMeta.dadoDeBaja && (
                <Card className="compact-form-card" style={{ marginBottom: '0.75rem', borderColor: 'rgba(239, 68, 68, 0.4)', background: 'rgba(239, 68, 68, 0.08)' }}>
                    <p style={{ margin: 0, color: '#fca5a5', fontSize: '0.86rem' }}>
                        <strong>Atleta dado de baja:</strong> esta persona ya no figura como atleta activo y se conserva solo por su historial en eventos pasados.
                        {rolesOtrosTexto ? ` Sigue activo como ${rolesOtrosTexto}.` : ''}
                    </p>
                </Card>
            )}
            <Card className="compact-form-card">
                <form onSubmit={handleSubmit} noValidate>
                    {hasFieldErrors && (
                        <FormErrorsBanner errors={fieldErrors} labels={FIELD_LABELS} />
                    )}
                    <div className="form-grid">
                        <h3 className="form-section-title">Datos Personales</h3>
                        <div className="form-group">
                            <label>Nombre *</label>
                            <input name="nombre" value={formData.nombre} onChange={handleChange} className={`form-input ${fieldErrors.nombre ? 'error' : ''}`} aria-invalid={!!fieldErrors.nombre} />
                            <FieldError message={fieldErrors.nombre} />
                        </div>
                        <div className="form-group">
                            <label>Apellido *</label>
                            <input name="apellido" value={formData.apellido} onChange={handleChange} className={`form-input ${fieldErrors.apellido ? 'error' : ''}`} aria-invalid={!!fieldErrors.apellido} />
                            <FieldError message={fieldErrors.apellido} />
                        </div>
                        <div className="form-group">
                            <label>Documento *</label>
                            <input
                                name="documento"
                                value={formData.documento}
                                onChange={handleChange}
                                className={`form-input ${fieldErrors.documento || docCheck.isTaken ? 'error' : (docCheck.isAvailable ? 'valid' : '')}`}
                                aria-invalid={!!(fieldErrors.documento || docCheck.isTaken)}
                            />
                            <FieldError message={fieldErrors.documento} />
                            {!fieldErrors.documento && docCheck.isChecking && (
                                <span className="doc-check-status doc-check-checking">
                                    <Loader2 size={13} className="doc-check-spin" /> {docCheck.message}
                                </span>
                            )}
                            {!fieldErrors.documento && docCheck.isAvailable && (
                                <span className="doc-check-status doc-check-available">
                                    <CheckCircle size={13} /> {docCheck.message}
                                </span>
                            )}
                            {!fieldErrors.documento && docCheck.isTaken && (
                                <span className="doc-check-status doc-check-duplicate" role="alert">
                                    <XCircle size={13} /> {docCheck.message}
                                </span>
                            )}
                            {!fieldErrors.documento && docCheck.status === 'error' && (
                                <span className="doc-check-status doc-check-error">
                                    <AlertCircle size={13} /> {docCheck.message}
                                </span>
                            )}
                        </div>
                        <div className="form-group">
                            <label>Fecha Nacimiento *</label>
                            <input type="date" name="fechaNacimiento" value={formData.fechaNacimiento} onChange={handleChange} className={`form-input ${fieldErrors.fechaNacimiento ? 'error' : ''}`} aria-invalid={!!fieldErrors.fechaNacimiento} />
                            <FieldError message={fieldErrors.fechaNacimiento} />
                        </div>
                        <div className="form-group">
                            <label>Sexo *</label>
                            <select name="sexo" value={formData.sexo} onChange={handleChange} className={`form-input ${fieldErrors.sexo ? 'error' : ''}`}>
                                <option value={1}>Masculino</option>
                                <option value={2}>Femenino</option>
                            </select>
                            <FieldError message={fieldErrors.sexo} />
                        </div>
                        <div className="form-group">
                            <label>Email {esMenor && '(opcional - se usará el del tutor si está vacío)'}</label>
                            <input type="email" name="email" value={formData.email} onChange={handleChange} className={`form-input ${fieldErrors.email ? 'error' : ''}`} />
                            <FieldError message={fieldErrors.email} />
                        </div>
                        <div className="form-group">
                            <label>Teléfono {esMenor && '(opcional - se usará el del tutor si está vacío)'}</label>
                            <input name="telefono" value={formData.telefono} onChange={handleChange} className={`form-input ${fieldErrors.telefono ? 'error' : ''}`} />
                            <FieldError message={fieldErrors.telefono} />
                        </div>
                        <div className="form-group">
                            <label>Dirección</label>
                            <input name="direccion" value={formData.direccion} onChange={handleChange} className={`form-input ${fieldErrors.direccion ? 'error' : ''}`} />
                            <FieldError message={fieldErrors.direccion} />
                        </div>

                        <AtletaPendingPhotos
                            value={pendingPhotos}
                            onChange={setPendingPhotos}
                            entityLabel="atleta"
                        />

                        {esMenor && (
                            <>
                                <h3 className="form-section-title">Datos del Tutor (Menor de 18 años)</h3>
                                <div className="form-group">
                                    <label>Documento del Tutor *</label>
                                    <input
                                        id="tutorDocumento"
                                        name="documento"
                                        value={tutorData.documento}
                                        onChange={handleTutorChange}
                                        className={`form-input ${fieldErrors.tutorDocumento ? 'error' : ''}`}
                                        aria-invalid={!!fieldErrors.tutorDocumento}
                                        placeholder="Buscar por documento..."
                                    />
                                    <FieldError message={fieldErrors.tutorDocumento} />
                                    {tutorData.existe && <small className="form-hint" style={{ color: 'var(--success)' }}>✓ Tutor encontrado en el sistema</small>}
                                </div>
                                <div className="form-group">
                                    <label>Nombre del Tutor *</label>
                                    <input
                                        id="tutorNombre"
                                        name="nombre"
                                        value={tutorData.nombre}
                                        onChange={handleTutorChange}
                                        className={`form-input ${fieldErrors.tutorNombre ? 'error' : ''}`}
                                        aria-invalid={!!fieldErrors.tutorNombre}
                                        disabled={tutorData.existe}
                                    />
                                    <FieldError message={fieldErrors.tutorNombre} />
                                </div>
                                <div className="form-group">
                                    <label>Apellido del Tutor *</label>
                                    <input
                                        id="tutorApellido"
                                        name="apellido"
                                        value={tutorData.apellido}
                                        onChange={handleTutorChange}
                                        className={`form-input ${fieldErrors.tutorApellido ? 'error' : ''}`}
                                        aria-invalid={!!fieldErrors.tutorApellido}
                                        disabled={tutorData.existe}
                                    />
                                    <FieldError message={fieldErrors.tutorApellido} />
                                </div>
                                <div className="form-group">
                                    <label>Parentesco *</label>
                                    <select id="tutorParentesco" name="parentesco" value={tutorData.parentesco} onChange={handleTutorChange} className={`form-input ${fieldErrors.tutorParentesco ? 'error' : ''}`}>
                                        {Object.entries(PARENTESCO_MAP).map(([key, label]) => (
                                            <option key={key} value={key}>{label}</option>
                                        ))}
                                    </select>
                                    <FieldError message={fieldErrors.tutorParentesco} />
                                </div>
                                <div className="form-group">
                                    <label>Teléfono del Tutor</label>
                                    <input
                                        id="tutorTelefono"
                                        name="telefono"
                                        value={tutorData.telefono}
                                        onChange={handleTutorChange}
                                        className={`form-input ${fieldErrors.tutorTelefono ? 'error' : ''}`}
                                        disabled={tutorData.existe}
                                    />
                                    <FieldError message={fieldErrors.tutorTelefono} />
                                </div>
                                <div className="form-group">
                                    <label>Email del Tutor</label>
                                    <input
                                        id="tutorEmail"
                                        type="email"
                                        name="email"
                                        value={tutorData.email}
                                        onChange={handleTutorChange}
                                        className={`form-input ${fieldErrors.tutorEmail ? 'error' : ''}`}
                                        disabled={tutorData.existe}
                                    />
                                    <FieldError message={fieldErrors.tutorEmail} />
                                </div>
                            </>
                        )}

                        <h3 className="form-section-title">Datos Deportivos</h3>
                        <div className="form-group">
                            <label>Club</label>
                            <input
                                value={user?.clubNombre || (clubId ? `Club ID: ${clubId}` : 'Club no detectado en la sesión')}
                                className="form-input"
                                disabled
                            />
                            <small className="form-hint">
                                {clubId
                                    ? 'El atleta se registrará automáticamente en tu club'
                                    : 'Error: reiniciá sesión; no hay club asociado al usuario'}
                            </small>
                        </div>
                        <div className="form-group">
                            <label>Categoría</label>
                            <select name="categoria" value={formData.categoria} onChange={handleChange} className="form-input">
                                {Object.entries(CATEGORIA_MAP).map(([key, label]) => (
                                    <option key={key} value={key}>{label}</option>
                                ))}
                            </select>
                        </div>
                        <div className="form-group checkbox-group">
                            <input type="checkbox" name="presentoAptoMedico" checked={formData.presentoAptoMedico} onChange={handleChange} id="apto" />
                            <label htmlFor="apto">Presentó Apto Médico</label>
                        </div>
                        <div className="form-group checkbox-group">
                            <input type="checkbox" name="perteneceSeleccion" checked={formData.perteneceSeleccion} onChange={handleChange} id="seleccion" />
                            <label htmlFor="seleccion">Pertenece a Selección</label>
                        </div>
                        {id && (
                            <div className="form-group">
                                <label>Estado de Pago (Matrícula)</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', padding: '0.35rem 0' }}>
                                    <span className={`badge badge-${getEstadoPagoColor(formData.estadoPago)}`}>
                                        {getEstadoPagoLabel(formData.estadoPago)}
                                    </span>
                                    <small style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                                        Gestionado por la Federación a través de la sección Pagos.
                                    </small>
                                </div>
                            </div>
                        )}

                        <h3 className="form-section-title">Becas</h3>
                        <div className="form-group checkbox-group">
                            <input type="checkbox" name="becadoEnard" checked={formData.becadoEnard} onChange={handleChange} id="enard" />
                            <label htmlFor="enard">{labelBecado1}</label>
                        </div>
                        <div className="form-group checkbox-group">
                            <input type="checkbox" name="becadoSdn" checked={formData.becadoSdn} onChange={handleChange} id="sdn" />
                            <label htmlFor="sdn">{labelBecado2}</label>
                        </div>
                        <div className="form-group">
                            <label>Monto Beca</label>
                            <input type="number" name="montoBeca" value={formData.montoBeca} onChange={handleChange} className={`form-input ${fieldErrors.montoBeca ? 'error' : ''}`} />
                            <FieldError message={fieldErrors.montoBeca} />
                        </div>
                    </div>
                    <div className="form-actions">
                        <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/club/atletas')}>Cancelar</Button>
                        <Button type="submit" variant="primary" size="sm" isLoading={loading} disabled={docCheck.isTaken}>
                            <Save size={16} /> {id ? 'Actualizar' : 'Guardar'} Atleta
                        </Button>
                    </div>
                </form>
            </Card>

            <ConfirmationModal
                isOpen={modalConfig.isOpen}
                onClose={handleModalClose}
                onConfirm={handleModalClose}
                title={modalConfig.title}
                message={modalConfig.message}
                confirmText={modalConfig.type === 'danger' ? 'Entendido' : 'Aceptar'}
                showCancel={false}
                type={modalConfig.type}
            />

            <ConfirmationModal
                isOpen={showDejarAtletaModal}
                onClose={() => !bajandoRolAtleta && setShowDejarAtletaModal(false)}
                onConfirm={handleConfirmDejarAtleta}
                title="Dejar de ser atleta"
                message={`¿Confirmás que esta persona deje de ser atleta? Seguirá activa como ${rolesOtrosTexto || 'Delegado / Tutor'}. Si está inscripta en un evento que aún no se realizó, la solicitud será rechazada. Si participó en eventos pasados, quedará marcada como "Dado de baja" para conservar su historial; si nunca estuvo inscripta, dejará de aparecer en la grilla de atletas.`}
                confirmText="Confirmar baja de atleta"
                cancelText="Cancelar"
                type="warning"
                isLoading={bajandoRolAtleta}
            />
        </div>
    );
};

export default ClubAtletasForm;
