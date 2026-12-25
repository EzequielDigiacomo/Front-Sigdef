import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { api } from '../../../services/api';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import { ArrowLeft, Save } from 'lucide-react';
import { validateRequiredFields } from '../../../utils/formFieldErrors';
import useFormFieldErrors from '../../../hooks/useFormFieldErrors';
import FieldError from '../../../components/forms/FieldError';
import FormErrorsBanner from '../../../components/forms/FormErrorsBanner';
import notify from '../../../services/notify';
import '../../../styles/CompactForm.css';

const FIELD_LABELS = {
    nombre: 'Nombre institucional',
    siglas: 'Sigla / Acrónimo',
    email: 'Email oficial',
    telefono: 'Teléfono',
    direccion: 'Dirección',
    estadoMatricula: 'Estado de matrícula',
};

const ClubesForm = () => {
    const { id, fedId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState({
        nombre: '',
        siglas: '',
        email: '',
        telefono: '',
        direccion: '',
        estadoMatricula: 0
    });
    const {
        fieldErrors,
        clearFieldError,
        clearFieldErrors,
        applyApiError,
        applyErrors,
        hasFieldErrors,
    } = useFormFieldErrors(FIELD_LABELS);

    useEffect(() => {
        if (id) {
            api.get(`/Clubes/${id}`).then(data => {
                setFormData({
                    nombre: data.nombre || data.Nombre || '',
                    siglas: data.sigla || data.Sigla || data.siglas || data.Siglas || '',
                    email: data.email || data.Email || '',
                    telefono: data.telefono || data.Telefono || '',
                    direccion: data.direccion || data.Direccion || '',
                    estadoMatricula: data.estadoMatricula || data.EstadoMatricula || 1
                });
            }).catch(err => {
                console.error(err);
            });
        }
    }, [id]);

    const handleNavigateBack = () => {
        if (location.state?.returnPath) {
            navigate(location.state.returnPath);
        } else if (fedId) {
            navigate(`/superadmin/federacion/${fedId}/clubes`);
        } else {
            navigate('/dashboard/clubes');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        clearFieldErrors();

        const clientErrors = validateRequiredFields(formData, {
            nombre: 'El nombre institucional es obligatorio.',
        });
        if (Object.keys(clientErrors).length) {
            applyErrors(clientErrors);
            return;
        }

        setLoading(true);
        try {
            const payload = {
                nombre: formData.nombre,
                sigla: formData.siglas, // backend usa 'sigla'
                email: formData.email,
                telefono: formData.telefono,
                direccion: formData.direccion,
                estadoMatricula: parseInt(formData.estadoMatricula),
                federacionId: fedId ? parseInt(fedId) : null
            };
            if (id) {
                await api.put(`/Clubes/${id}`, payload);
            } else {
                await api.post('/Clubes', payload);
            }
            handleNavigateBack();
        } catch (error) {
            console.error('Error guardando club:', error);
            const mapped = applyApiError(error);
            if (!Object.keys(mapped).length) {
                notify.error(error.message || 'Error al guardar el club');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        clearFieldError(e.target.name);
    };

    return (
        <div className="page-container compact-form">
            <div className="page-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <Button variant="ghost" size="sm" onClick={handleNavigateBack}>
                        <ArrowLeft size={18} />
                    </Button>
                    <h2 className="page-title">{id ? 'Editar Club' : 'Nuevo Club'}</h2>
                </div>
            </div>

            <Card className="compact-form-card">
                <form onSubmit={handleSubmit} noValidate>
                    {hasFieldErrors && (
                        <FormErrorsBanner errors={fieldErrors} labels={FIELD_LABELS} />
                    )}
                    <div className="form-grid">
                        <h3 className="form-section-title">Datos Identificatorios</h3>

                        <div className="form-group">
                            <label>Nombre Institucional *</label>
                            <input name="nombre" value={formData.nombre} onChange={handleChange} className={`form-input ${fieldErrors.nombre ? 'error' : ''}`} aria-invalid={!!fieldErrors.nombre} />
                            <FieldError message={fieldErrors.nombre} />
                        </div>
                        <div className="form-group">
                            <label>Sigla / Acrónimo</label>
                            <input name="siglas" value={formData.siglas} onChange={handleChange} className={`form-input ${fieldErrors.siglas ? 'error' : ''}`} maxLength="10" placeholder="Ej: CFD, CNS..." />
                            <FieldError message={fieldErrors.siglas} />
                        </div>

                        <h3 className="form-section-title">Información de Contacto</h3>

                        <div className="form-group">
                            <label>Email Oficial</label>
                            <input type="email" name="email" value={formData.email} onChange={handleChange} className={`form-input ${fieldErrors.email ? 'error' : ''}`} placeholder="contacto@club.org" />
                            <FieldError message={fieldErrors.email} />
                        </div>
                        <div className="form-group">
                            <label>Teléfono</label>
                            <input name="telefono" value={formData.telefono} onChange={handleChange} className={`form-input ${fieldErrors.telefono ? 'error' : ''}`} placeholder="+54 11 ..." />
                            <FieldError message={fieldErrors.telefono} />
                        </div>
                        <div className="form-group full-width">
                            <label>Dirección / Ubicación / Sede</label>
                            <input name="direccion" value={formData.direccion} onChange={handleChange} className={`form-input ${fieldErrors.direccion ? 'error' : ''}`} placeholder="Ciudad, Provincia..." />
                            <FieldError message={fieldErrors.direccion} />
                        </div>

                        <h3 className="form-section-title">Estado Administrativo</h3>

                        <div className="form-group">
                            <label>Estado de Matrícula (Federación)</label>
                            <select name="estadoMatricula" value={formData.estadoMatricula} onChange={handleChange} className={`form-input ${fieldErrors.estadoMatricula ? 'error' : ''}`}>
                                <option value="0">Pendiente</option>
                                <option value="1">Pagado (Al Día)</option>
                                <option value="2">Vencido</option>
                                <option value="3">Parcial</option>
                            </select>
                            <FieldError message={fieldErrors.estadoMatricula} />
                        </div>
                    </div>

                    <div className="form-actions">
                        <Button type="button" variant="secondary" size="sm" onClick={handleNavigateBack}>Cancelar</Button>
                        <Button type="submit" variant="primary" size="sm" isLoading={loading}>
                            <Save size={16} /> Guardar Club
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
};

export default ClubesForm;
