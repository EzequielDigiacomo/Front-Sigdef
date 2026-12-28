import React from 'react';
import { ExternalLink, UserCheck } from 'lucide-react';
import { CATEGORIA_MAP } from '../../utils/enums';
import { getCategoryByAge } from '../../utils/categoryConfig';
import useFederacionConfig from '../../hooks/useFederacionConfig';
import Button from '../common/Button';
import FieldError from './FieldError';

export const emptyDelegadoAtletaData = () => ({
    categoria: 0,
    estadoPago: 0,
    presentoAptoMedico: false,
    fechaVencimientoApto: '',
    perteneceSeleccion: false,
    becadoEnard: false,
    becadoSdn: false,
    montoBeca: 0,
});

export const calcularEdadDesdeFecha = (fechaNacimiento) => {
    if (!fechaNacimiento) return null;
    const nacimiento = new Date(fechaNacimiento);
    if (Number.isNaN(nacimiento.getTime())) return null;
    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mes = hoy.getMonth() - nacimiento.getMonth();
    if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) edad--;
    return edad;
};

export const categoriaDesdeFechaNacimiento = (fechaNacimiento) => {
    const edad = calcularEdadDesdeFecha(fechaNacimiento);
    if (edad == null || edad < 0) return 0;
    return getCategoryByAge(edad);
};

export const mapAtletaResponseToData = (data) => {
    if (!data || typeof data !== 'object') return emptyDelegadoAtletaData();
    const rawVenc = data.fechaVencimientoApto ?? data.FechaVencimientoApto ?? '';
    return {
        categoria: data.categoria ?? data.Categoria ?? 0,
        estadoPago: data.estadoPago ?? data.EstadoPago ?? 0,
        presentoAptoMedico: Boolean(data.presentoAptoMedico ?? data.PresentoAptoMedico),
        fechaVencimientoApto: rawVenc ? String(rawVenc).slice(0, 10) : '',
        perteneceSeleccion: Boolean(data.perteneceSeleccion ?? data.PerteneceSeleccion),
        becadoEnard: Boolean(data.becadoEnard ?? data.BecadoEnard),
        becadoSdn: Boolean(data.becadoSdn ?? data.BecadoSdn),
        montoBeca: data.montoBeca ?? data.MontoBeca ?? 0,
    };
};

export const buildAtletaPayloadFromDelegado = ({ participanteId, idClub, idFederacion, atletaData }) => ({
    ParticipanteId: Number(participanteId),
    IdClub: idClub ? parseInt(idClub, 10) : null,
    ...(idFederacion ? { IdFederacion: parseInt(idFederacion, 10) } : {}),
    Categoria: parseInt(atletaData.categoria, 10) || 0,
    BecadoEnard: Boolean(atletaData.becadoEnard),
    BecadoSdn: Boolean(atletaData.becadoSdn),
    MontoBeca: parseFloat(atletaData.montoBeca) || 0,
    PresentoAptoMedico: Boolean(atletaData.presentoAptoMedico),
    FechaVencimientoApto: atletaData.fechaVencimientoApto || null,
    EstadoPago: parseInt(atletaData.estadoPago, 10) || 0,
    PerteneceSeleccion: Boolean(atletaData.perteneceSeleccion),
    FechaAptoMedico: null,
});

export const isAtletaEstadoBaja = (data) => {
    if (!data || typeof data !== 'object') return false;
    const raw = data.estadoFichaje ?? data.EstadoFichaje;
    if (data.dadoDeBaja === true || data.DadoDeBaja === true) return true;
    if (raw === 4 || raw === '4') return true;
    return String(raw ?? '').trim().toLowerCase() === 'baja';
};

const DelegadoAtletaFields = ({
    esAtleta,
    onToggleEsAtleta,
    atletaData,
    onChangeAtleta,
    fieldErrors = {},
    idPrefix = 'del',
    fedId = null,
    alreadyAtleta = false,
    atletaInactivo = false,
    onOpenAtleta = null,
    roleLabel = 'delegado',
    allowEstadoPagoEdit = true,
}) => {
    const { labelBecado1, labelBecado2 } = useFederacionConfig(fedId);
    const handleInput = (e) => {
        const { name, value, type, checked } = e.target;
        const parsed =
            type === 'checkbox'
                ? checked
                : (['categoria', 'estadoPago'].includes(name) ? parseInt(value, 10) || 0 : value);
        onChangeAtleta(name, parsed);
    };

    const toggleId = `${idPrefix}-esAtleta`;
    const aptoId = `${idPrefix}-apto`;
    const seleccionId = `${idPrefix}-seleccion`;
    const enardId = `${idPrefix}-enard`;
    const sdnId = `${idPrefix}-sdn`;

    if (alreadyAtleta) {
        return (
            <div className="form-group full-width delegado-atleta-banner">
                <div className="delegado-atleta-banner-info">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                        <UserCheck size={16} />
                        Esta persona ya está registrada como atleta activo
                    </span>
                    <small>
                        Su ficha deportiva y la baja del rol de atleta se gestionan desde el módulo de Atletas.
                    </small>
                </div>
                {onOpenAtleta && (
                    <Button type="button" variant="secondary" size="sm" onClick={onOpenAtleta}>
                        <ExternalLink size={14} style={{ marginRight: '0.35rem' }} />
                        Ver / editar perfil de Atleta
                    </Button>
                )}
            </div>
        );
    }

    return (
        <>
            <div className="form-group checkbox-group full-width delegado-atleta-toggle">
                <input
                    type="checkbox"
                    id={toggleId}
                    name="esAtleta"
                    checked={esAtleta}
                    onChange={(e) => onToggleEsAtleta(e.target.checked)}
                />
                <label htmlFor={toggleId} className="delegado-atleta-label">
                    <span>{atletaInactivo ? '¿Volver a registrarlo como atleta?' : '¿Es atleta?'}</span>
                    <span className={`delegado-atleta-pill ${esAtleta ? 'is-yes' : (atletaInactivo ? 'is-baja' : 'is-no')}`}>
                        {esAtleta ? 'Sí' : (atletaInactivo ? 'Dado de baja' : 'No')}
                    </span>
                </label>
                <span className="delegado-atleta-hint">
                    {esAtleta
                        ? (atletaInactivo
                            ? 'Al guardar se reactivará su ficha de atleta con estos datos deportivos.'
                            : 'Completá los datos deportivos para registrarlo también como atleta.')
                        : (atletaInactivo
                            ? 'Estuvo registrado como atleta anteriormente y fue dado de baja. Marcá si deseás reactivarlo.'
                            : `Marcá esta opción si el ${roleLabel} también compite como atleta.`)}
                </span>
            </div>

            {esAtleta && (
                <>
                    <h3 className="form-section-title">Datos Deportivos (Atleta)</h3>

                    <div className="form-group">
                        <label>Categoría</label>
                        <select
                            name="categoria"
                            value={atletaData.categoria}
                            onChange={handleInput}
                            className={`form-input ${fieldErrors.categoria ? 'error' : ''}`}
                        >
                            <option value={0}>Automática por edad</option>
                            {Object.entries(CATEGORIA_MAP).map(([key, label]) => (
                                <option key={key} value={key}>{label}</option>
                            ))}
                        </select>
                        <FieldError message={fieldErrors.categoria} />
                    </div>

                    {allowEstadoPagoEdit && (
                        <div className="form-group">
                            <label>Estado de Pago (Matrícula)</label>
                            <select
                                name="estadoPago"
                                value={atletaData.estadoPago}
                                onChange={handleInput}
                                className={`form-input ${fieldErrors.estadoPago ? 'error' : ''}`}
                            >
                                <option value="0">Adeudado (Pendiente)</option>
                                <option value="1">Abonado (Pagado)</option>
                                <option value="2">Vencido</option>
                                <option value="3">Parcial</option>
                            </select>
                            <FieldError message={fieldErrors.estadoPago} />
                        </div>
                    )}

                    <div className="form-group checkbox-group">
                        <input
                            type="checkbox"
                            name="presentoAptoMedico"
                            checked={atletaData.presentoAptoMedico}
                            onChange={handleInput}
                            id={aptoId}
                        />
                        <label htmlFor={aptoId}>Presentó Apto Médico</label>
                    </div>

                    <div className="form-group">
                        <label>Vencimiento apto médico</label>
                        <input
                            type="date"
                            name="fechaVencimientoApto"
                            value={atletaData.fechaVencimientoApto}
                            onChange={handleInput}
                            className={`form-input ${fieldErrors.fechaVencimientoApto ? 'error' : ''}`}
                        />
                        <small style={{ color: 'var(--text-secondary)' }}>
                            Al cargar el documento del apto médico, su vigencia se calcula automáticamente por un año desde la carga.
                        </small>
                        <FieldError message={fieldErrors.fechaVencimientoApto} />
                    </div>

                    <div className="form-group checkbox-group">
                        <input
                            type="checkbox"
                            name="perteneceSeleccion"
                            checked={atletaData.perteneceSeleccion}
                            onChange={handleInput}
                            id={seleccionId}
                        />
                        <label htmlFor={seleccionId}>Pertenece a Selección</label>
                    </div>

                    <h3 className="form-section-title">Becas</h3>

                    <div className="form-group checkbox-group">
                        <input
                            type="checkbox"
                            name="becadoEnard"
                            checked={atletaData.becadoEnard}
                            onChange={handleInput}
                            id={enardId}
                        />
                        <label htmlFor={enardId}>{labelBecado1}</label>
                    </div>

                    <div className="form-group checkbox-group">
                        <input
                            type="checkbox"
                            name="becadoSdn"
                            checked={atletaData.becadoSdn}
                            onChange={handleInput}
                            id={sdnId}
                        />
                        <label htmlFor={sdnId}>{labelBecado2}</label>
                    </div>

                    <div className="form-group">
                        <label>Monto Beca</label>
                        <input
                            type="number"
                            name="montoBeca"
                            value={atletaData.montoBeca}
                            onChange={handleInput}
                            className={`form-input ${fieldErrors.montoBeca ? 'error' : ''}`}
                        />
                        <FieldError message={fieldErrors.montoBeca} />
                    </div>
                </>
            )}
        </>
    );
};

export default DelegadoAtletaFields;
