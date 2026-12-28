import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import PageHeader from '../../../components/common/PageHeader';
import { Shield, MapPin, Phone, Mail, CreditCard, Edit, Check, X, Building, User, Award, DollarSign } from 'lucide-react';
import notify from '../../../services/notify';
import {
    DEFAULT_BECA_1,
    DEFAULT_BECA_2,
    updateFederacionConfigCache,
} from '../../../hooks/useFederacionConfig';
import VigenciaAfiliaciones from './VigenciaAfiliaciones';
import './FederacionDetalles.css';

const display = (value, fallback = '—') => {
    if (value == null || String(value).trim() === '') return fallback;
    return value;
};

const formatTarifa = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return 'Sin definir ($0)';
    return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(num);
};

const FieldRow = ({ icon: Icon, label, value }) => (
    <div className="fed-field">
        {Icon ? <Icon size={18} className="fed-field-icon" /> : <span className="fed-field-icon" />}
        <div className="fed-field-body">
            <span className="fed-field-label">{label}</span>
            <span className="fed-field-value">{display(value)}</span>
        </div>
    </div>
);

const FederacionDetalles = () => {
    const { fedId } = useParams();
    const { user } = useAuth();
    const effectiveFedId = fedId || user?.idFederacion || null;
    const backPath = fedId ? `/superadmin/federacion/${fedId}` : '/dashboard';
    const [federacion, setFederacion] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState({
        nombre: '',
        cuit: '',
        email: '',
        telefono: '',
        direccion: '',
        bancoNombre: '',
        tipoCuenta: '',
        numeroCuenta: '',
        titularCuenta: '',
        emailCobro: '',
        nombreBeca1: DEFAULT_BECA_1,
        nombreBeca2: DEFAULT_BECA_2,
        tarifaAtleta: '',
        tarifaClub: '',
    });

    useEffect(() => {
        loadFederacion();
    }, [effectiveFedId]);

    const loadFederacion = async () => {
        try {
            setLoading(true);
            let data = null;

            if (effectiveFedId) {
                data = await api.get(`/Federaciones/${effectiveFedId}`);
            } else {
                const response = await api.get('/Federaciones');

                if (response && Array.isArray(response) && response.length > 0) {
                    data = response[0];
                } else if (response && (response.id || response.idFederacion)) {
                    data = response;
                } else {
                    try {
                        data = await api.get('/Federaciones/1');
                    } catch {
                        console.warn('No se pudo cargar federación ID 1');
                    }
                }
            }

            if (data) {
                setFederacion(data);
                setFormData({
                    nombre: data.nombre || '',
                    cuit: data.cuit || '',
                    email: data.email || '',
                    telefono: data.telefono || '',
                    direccion: data.direccion || '',
                    bancoNombre: data.bancoNombre || '',
                    tipoCuenta: data.tipoCuenta || '',
                    numeroCuenta: data.numeroCuenta || '',
                    titularCuenta: data.titularCuenta || '',
                    emailCobro: data.emailCobro || '',
                    nombreBeca1: data.nombreBeca1 || data.NombreBeca1 || DEFAULT_BECA_1,
                    nombreBeca2: data.nombreBeca2 || data.NombreBeca2 || DEFAULT_BECA_2,
                    tarifaAtleta: String(data.tarifaAtleta ?? data.TarifaAtleta ?? 0),
                    tarifaClub: String(data.tarifaClub ?? data.TarifaClub ?? 0),
                });
                const resolvedId = effectiveFedId || data.id || data.idFederacion;
                updateFederacionConfigCache(resolvedId, data);
            }
        } catch (error) {
            console.error('Error cargando federacion:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleSave = async (e) => {
        if (e) e.preventDefault();
        setSaving(true);
        try {
            const parsedTarifaAtleta = Math.max(0, parseFloat(formData.tarifaAtleta) || 0);
            const parsedTarifaClub = Math.max(0, parseFloat(formData.tarifaClub) || 0);
            const payload = {
                ...formData,
                nombreBeca1: String(formData.nombreBeca1 || '').trim() || DEFAULT_BECA_1,
                nombreBeca2: String(formData.nombreBeca2 || '').trim() || DEFAULT_BECA_2,
                tarifaAtleta: parsedTarifaAtleta,
                tarifaClub: parsedTarifaClub,
            };
            const targetFedId = effectiveFedId || federacion.id || federacion.idFederacion;
            await api.put(`/Federaciones/${targetFedId}`, payload);
            setFederacion((prev) => ({ ...prev, ...payload }));
            setFormData({
                ...payload,
                tarifaAtleta: String(parsedTarifaAtleta),
                tarifaClub: String(parsedTarifaClub),
            });
            updateFederacionConfigCache(targetFedId, payload);
            setIsEditing(false);
            notify.success('Configuración de la federación guardada.');
        } catch (error) {
            console.error('Error guardando federación:', error);
            notify.error('Ocurrió un error al intentar guardar los cambios.');
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = () => {
        setFormData({
            nombre: federacion.nombre || '',
            cuit: federacion.cuit || '',
            email: federacion.email || '',
            telefono: federacion.telefono || '',
            direccion: federacion.direccion || '',
            bancoNombre: federacion.bancoNombre || '',
            tipoCuenta: federacion.tipoCuenta || '',
            numeroCuenta: federacion.numeroCuenta || '',
            titularCuenta: federacion.titularCuenta || '',
            emailCobro: federacion.emailCobro || '',
            nombreBeca1: federacion.nombreBeca1 || federacion.NombreBeca1 || DEFAULT_BECA_1,
            nombreBeca2: federacion.nombreBeca2 || federacion.NombreBeca2 || DEFAULT_BECA_2,
            tarifaAtleta: String(federacion.tarifaAtleta ?? federacion.TarifaAtleta ?? 0),
            tarifaClub: String(federacion.tarifaClub ?? federacion.TarifaClub ?? 0),
        });
        setIsEditing(false);
    };

    if (loading) {
        return (
            <div className="page-container fed-page">
                <p className="fed-loading">Cargando...</p>
            </div>
        );
    }

    if (!federacion) {
        return (
            <div className="page-container fed-page">
                <PageHeader title="Federación" icon={Shield} backTo={backPath} />
                <Card className="fed-card">
                    <p className="fed-empty">No se encontró información de la federación.</p>
                </Card>
            </div>
        );
    }

    return (
        <div className="page-container fed-page">
            <PageHeader
                title="Federación"
                icon={Shield}
                backTo={backPath}
                actions={
                    !isEditing ? (
                        <Button onClick={() => setIsEditing(true)} size="sm">
                            <Edit size={16} /> Editar
                        </Button>
                    ) : (
                        <div className="fed-header-actions">
                            <Button variant="ghost" size="sm" onClick={handleCancel} disabled={saving}>
                                <X size={16} /> Cancelar
                            </Button>
                            <Button size="sm" onClick={handleSave} isLoading={saving} disabled={saving}>
                                <Check size={16} /> Guardar
                            </Button>
                        </div>
                    )
                }
            />

            <Card className={`fed-card${isEditing ? ' fed-card--edit' : ''}`}>
                {isEditing ? (
                    <form className="fed-form" onSubmit={handleSave}>
                        <div className="fed-identity fed-identity--edit">
                            <div className="fed-avatar">
                                <Shield size={22} />
                            </div>
                            <div className="form-group fed-name-field">
                                <label>Nombre</label>
                                <input
                                    type="text"
                                    name="nombre"
                                    className="form-input"
                                    value={formData.nombre}
                                    onChange={handleInputChange}
                                    required
                                />
                            </div>
                        </div>

                        <div className="fed-sections">
                            <section>
                                <h3 className="fed-section-title">Contacto</h3>
                                <div className="fed-form-grid">
                                    <div className="form-group">
                                        <label>Dirección</label>
                                        <input
                                            type="text"
                                            name="direccion"
                                            className="form-input"
                                            value={formData.direccion}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Teléfono</label>
                                        <input
                                            type="text"
                                            name="telefono"
                                            className="form-input"
                                            value={formData.telefono}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Email</label>
                                        <input
                                            type="email"
                                            name="email"
                                            className="form-input"
                                            value={formData.email}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>CUIT</label>
                                        <input
                                            type="text"
                                            name="cuit"
                                            className="form-input"
                                            value={formData.cuit}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                </div>
                            </section>

                            <section>
                                <h3 className="fed-section-title">Datos bancarios</h3>
                                <div className="fed-form-grid">
                                    <div className="form-group">
                                        <label>Banco</label>
                                        <input
                                            type="text"
                                            name="bancoNombre"
                                            className="form-input"
                                            value={formData.bancoNombre}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Tipo de cuenta</label>
                                        <select
                                            name="tipoCuenta"
                                            className="form-input"
                                            value={formData.tipoCuenta}
                                            onChange={handleInputChange}
                                        >
                                            <option value="">Seleccione...</option>
                                            <option value="Caja de Ahorros">Caja de Ahorros</option>
                                            <option value="Cuenta Corriente">Cuenta Corriente</option>
                                            <option value="Otro">Otro</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label>Nº cuenta / CBU</label>
                                        <input
                                            type="text"
                                            name="numeroCuenta"
                                            className="form-input"
                                            value={formData.numeroCuenta}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Titular</label>
                                        <input
                                            type="text"
                                            name="titularCuenta"
                                            className="form-input"
                                            value={formData.titularCuenta}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                    <div className="form-group fed-form-span">
                                        <label>Email de cobro</label>
                                        <input
                                            type="email"
                                            name="emailCobro"
                                            className="form-input"
                                            value={formData.emailCobro}
                                            onChange={handleInputChange}
                                        />
                                    </div>
                                </div>
                            </section>

                            <section>
                                <h3 className="fed-section-title">Configuración — Becas</h3>
                                <p className="fed-section-hint">
                                    Personalizá el organismo o nombre que aparece luego de la palabra &ldquo;Becado&rdquo; en atletas, delegados y entrenadores de esta federación.
                                </p>
                                <div className="fed-form-grid">
                                    <div className="form-group">
                                        <label>Beca 1 (ej. ENARD, CONADE, IND)</label>
                                        <input
                                            type="text"
                                            name="nombreBeca1"
                                            className="form-input"
                                            maxLength={60}
                                            placeholder={DEFAULT_BECA_1}
                                            value={formData.nombreBeca1}
                                            onChange={handleInputChange}
                                        />
                                        <span className="fed-field-preview">
                                            Se verá como: <strong>Becado {(formData.nombreBeca1 || '').trim() || DEFAULT_BECA_1}</strong>
                                        </span>
                                    </div>
                                    <div className="form-group">
                                        <label>Beca 2 (ej. SDN, SENADE, Comité)</label>
                                        <input
                                            type="text"
                                            name="nombreBeca2"
                                            className="form-input"
                                            maxLength={60}
                                            placeholder={DEFAULT_BECA_2}
                                            value={formData.nombreBeca2}
                                            onChange={handleInputChange}
                                        />
                                        <span className="fed-field-preview">
                                            Se verá como: <strong>Becado {(formData.nombreBeca2 || '').trim() || DEFAULT_BECA_2}</strong>
                                        </span>
                                    </div>
                                </div>
                            </section>

                            <section>
                                <h3 className="fed-section-title">Tarifas</h3>
                                <p className="fed-section-hint">
                                    Definí el arancel de fichaje por atleta y la afiliación anual de cada club. Se muestran a los clubes en su módulo de Pagos y se precargan al registrar cobros.
                                </p>
                                <div className="fed-form-grid">
                                    <div className="form-group">
                                        <label>Tarifa x atleta ($)</label>
                                        <input
                                            type="number"
                                            name="tarifaAtleta"
                                            className="form-input"
                                            min="0"
                                            step="0.01"
                                            placeholder="0"
                                            value={formData.tarifaAtleta}
                                            onChange={handleInputChange}
                                        />
                                        <span className="fed-field-preview">
                                            Vista: <strong>{formatTarifa(formData.tarifaAtleta)}</strong>
                                        </span>
                                    </div>
                                    <div className="form-group">
                                        <label>Afiliación club ($)</label>
                                        <input
                                            type="number"
                                            name="tarifaClub"
                                            className="form-input"
                                            min="0"
                                            step="0.01"
                                            placeholder="0"
                                            value={formData.tarifaClub}
                                            onChange={handleInputChange}
                                        />
                                        <span className="fed-field-preview">
                                            Vista: <strong>{formatTarifa(formData.tarifaClub)}</strong>
                                        </span>
                                    </div>
                                </div>
                            </section>
                        </div>
                    </form>
                ) : (
                    <>
                        <div className="fed-identity">
                            <div className="fed-avatar">
                                <Shield size={22} />
                            </div>
                            <div className="fed-identity-text">
                                <h2>{federacion.nombre || 'Federación'}</h2>
                                <span className="badge badge-primary">Activa</span>
                            </div>
                        </div>

                        <div className="fed-grid">
                            <section>
                                <h3 className="fed-section-title">Contacto</h3>
                                <div className="fed-fields">
                                    <FieldRow icon={MapPin} label="Dirección" value={federacion.direccion} />
                                    <FieldRow icon={Phone} label="Teléfono" value={federacion.telefono} />
                                    <FieldRow icon={Mail} label="Email" value={federacion.email} />
                                    <FieldRow icon={Building} label="CUIT" value={federacion.cuit} />
                                </div>
                            </section>

                            <section>
                                <h3 className="fed-section-title">Datos bancarios</h3>
                                <div className="fed-fields">
                                    <FieldRow icon={Building} label="Banco" value={federacion.bancoNombre} />
                                    <FieldRow icon={CreditCard} label="Tipo de cuenta" value={federacion.tipoCuenta} />
                                    <FieldRow icon={CreditCard} label="Nº cuenta / CBU" value={federacion.numeroCuenta} />
                                    <FieldRow icon={User} label="Titular" value={federacion.titularCuenta} />
                                    <FieldRow icon={Mail} label="Email cobro" value={federacion.emailCobro} />
                                </div>
                            </section>

                            <section className="fed-grid-span">
                                <h3 className="fed-section-title">Configuración — Becas</h3>
                                <div className="fed-fields fed-fields--two-col">
                                    <FieldRow
                                        icon={Award}
                                        label="Etiqueta Beca 1"
                                        value={`Becado ${federacion.nombreBeca1 || federacion.NombreBeca1 || DEFAULT_BECA_1}`}
                                    />
                                    <FieldRow
                                        icon={Award}
                                        label="Etiqueta Beca 2"
                                        value={`Becado ${federacion.nombreBeca2 || federacion.NombreBeca2 || DEFAULT_BECA_2}`}
                                    />
                                </div>
                            </section>

                            <section className="fed-grid-span">
                                <h3 className="fed-section-title">Tarifas</h3>
                                <div className="fed-fields fed-fields--two-col">
                                    <FieldRow
                                        icon={DollarSign}
                                        label="Tarifa x atleta"
                                        value={formatTarifa(federacion.tarifaAtleta ?? federacion.TarifaAtleta)}
                                    />
                                    <FieldRow
                                        icon={DollarSign}
                                        label="Afiliación club"
                                        value={formatTarifa(federacion.tarifaClub ?? federacion.TarifaClub)}
                                    />
                                </div>
                            </section>
                        </div>
                    </>
                )}
            </Card>
            <VigenciaAfiliaciones federacionId={effectiveFedId || federacion.idFederacion || federacion.id} />
        </div>
    );
};

export default FederacionDetalles;
