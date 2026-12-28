import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import notify from '../../../services/notify';
import { fechaLocalISO, formatDia, sumarPeriodo } from '../../../utils/vigencia';
import './VigenciaAfiliaciones.css';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MAX = { dias: 3650, meses: 120, anios: 10 };
const UNIDADES = {
    dias: ['día', 'días'],
    meses: ['mes', 'meses'],
    anios: ['año', 'años'],
};

const diasDelMes = (mes) => new Date(Date.UTC(2024, Number(mes), 0)).getUTCDate();

const describir = (r) => {
    if (Number(r.modo) === 1) {
        const n = Number(r.cantidad);
        return `${n} ${UNIDADES[r.unidad]?.[n === 1 ? 0 : 1] || ''} desde la confirmación del pago`;
    }
    if (Number(r.modo) === 2) {
        return `Hasta el ${String(r.dia).padStart(2, '0')}/${String(r.mes).padStart(2, '0')} de cada año`;
    }
    return 'Sin vencimiento automático';
};

const ejemplo = (r) => {
    const hoy = fechaLocalISO();
    const n = Number(r.cantidad);
    if (Number(r.modo) === 1) {
        if (!Number.isInteger(n) || n < 1 || n > MAX[r.unidad]) return '';
        return formatDia(sumarPeriodo(hoy, n, r.unidad));
    }
    if (Number(r.modo) === 2) {
        const y = Number(hoy.slice(0, 4));
        const enAnio = (anio) => {
            const last = new Date(Date.UTC(anio, Number(r.mes), 0)).getUTCDate();
            return `${anio}-${String(r.mes).padStart(2, '0')}-${String(Math.min(Number(r.dia), last)).padStart(2, '0')}`;
        };
        const fin = enAnio(y);
        return formatDia(fin < hoy ? enAnio(y + 1) : fin);
    }
    return '';
};

const normalizar = (r = {}) => ({
    modo: Number(r.modo ?? 0),
    cantidad: r.cantidad ?? 12,
    unidad: r.unidad || 'meses',
    dia: Number(r.dia ?? 31),
    mes: Number(r.mes ?? 12),
});

const VigenciaAfiliaciones = ({ federacionId }) => {
    const { user } = useAuth();
    const role = String(user?.role || '').toUpperCase();
    const puedeEditar = ['FEDERACION', 'SUPERADMIN', 'ADMIN'].includes(role);
    const [config, setConfig] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [saving, setSaving] = useState(false);
    const [aplicar, setAplicar] = useState(false);

    const load = async () => {
        if (!federacionId) return;
        setLoading(true);
        setError(false);
        try {
            const data = await api.get(`/Federaciones/${federacionId}/vigencia-afiliaciones`, { silentErrors: true });
            setConfig({ club: normalizar(data?.club), atleta: normalizar(data?.atleta) });
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [federacionId]);

    const update = (tipo, patch) => {
        setConfig((prev) => {
            const next = { ...prev[tipo], ...patch };
            if (next.dia > diasDelMes(next.mes)) next.dia = diasDelMes(next.mes);
            return { ...prev, [tipo]: next };
        });
    };

    const save = async (e) => {
        e.preventDefault();
        for (const [tipo, nombre] of [['club', 'clubes'], ['atleta', 'atletas']]) {
            const r = config[tipo];
            const n = Number(r.cantidad);
            if (!Number.isInteger(n) || n < 1 || n > MAX[r.unidad]) {
                notify.error(`La vigencia de ${nombre} debe ser un número entero entre 1 y ${MAX[r.unidad]}.`);
                return;
            }
        }

        setSaving(true);
        try {
            const payload = {
                club: { ...config.club, cantidad: Number(config.club.cantidad) },
                atleta: { ...config.atleta, cantidad: Number(config.atleta.cantidad) },
                aplicarAExistentes: aplicar,
            };
            const data = await api.put(`/Federaciones/${federacionId}/vigencia-afiliaciones`, payload);
            setConfig({ club: normalizar(data?.club), atleta: normalizar(data?.atleta) });
            setAplicar(false);
            notify.success('Vigencia de afiliaciones guardada.');
        } catch (err) {
            notify.error(err?.message || 'No se pudo guardar la vigencia de afiliaciones.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card className="fed-card fed-vigencia">
            <h3 className="fed-section-title">Vigencia de afiliaciones</h3>
            <p className="fed-section-hint">
                Definí cuánto dura la afiliación de los clubes y de los atletas desde que la federación registra o aprueba el pago.
                La afiliación sigue vigente durante todo el día de vencimiento.
            </p>

            {loading ? (
                <p className="fed-section-hint">Cargando configuración...</p>
            ) : error || !config ? (
                <div className="fed-vigencia-error">
                    <span>No se pudo cargar la configuración de vigencia.</span>
                    <Button type="button" variant="secondary" size="sm" onClick={load}>Reintentar</Button>
                </div>
            ) : (
                <form onSubmit={save}>
                    <div className="fed-vigencia-grid">
                        {[['club', 'Afiliación de clubes'], ['atleta', 'Afiliación de atletas']].map(([tipo, titulo]) => {
                            const r = config[tipo];
                            const fin = ejemplo(r);
                            return (
                                <fieldset key={tipo} className="fed-vigencia-box" disabled={!puedeEditar || saving}>
                                    <legend>{titulo}</legend>
                                    <div className="form-group">
                                        <label htmlFor={`vigencia-${tipo}-modo`}>Tipo de vigencia</label>
                                        <select
                                            id={`vigencia-${tipo}-modo`}
                                            className="form-input"
                                            value={r.modo}
                                            onChange={(e) => {
                                                const modo = Number(e.target.value);
                                                const n = Number(r.cantidad);
                                                const patch = { modo };
                                                if (!Number.isInteger(n) || n < 1 || n > MAX[r.unidad]) {
                                                    patch.cantidad = 12;
                                                    patch.unidad = 'meses';
                                                }
                                                update(tipo, patch);
                                            }}
                                        >
                                            <option value={0}>Sin vencimiento automático</option>
                                            <option value={1}>Período desde el pago</option>
                                            <option value={2}>Fecha fija de cada año</option>
                                        </select>
                                    </div>

                                    {r.modo === 1 && (
                                        <div className="fed-vigencia-row">
                                            <div className="form-group">
                                                <label htmlFor={`vigencia-${tipo}-cantidad`}>Cantidad</label>
                                                <input
                                                    id={`vigencia-${tipo}-cantidad`}
                                                    type="number"
                                                    className="form-input"
                                                    min="1"
                                                    max={MAX[r.unidad]}
                                                    step="1"
                                                    required
                                                    value={r.cantidad}
                                                    onChange={(e) => update(tipo, { cantidad: e.target.value })}
                                                />
                                            </div>
                                            <div className="form-group">
                                                <label htmlFor={`vigencia-${tipo}-unidad`}>Unidad</label>
                                                <select
                                                    id={`vigencia-${tipo}-unidad`}
                                                    className="form-input"
                                                    value={r.unidad}
                                                    onChange={(e) => update(tipo, { unidad: e.target.value })}
                                                >
                                                    <option value="dias">Días</option>
                                                    <option value="meses">Meses</option>
                                                    <option value="anios">Años</option>
                                                </select>
                                            </div>
                                        </div>
                                    )}

                                    {r.modo === 2 && (
                                        <div className="fed-vigencia-row">
                                            <div className="form-group">
                                                <label htmlFor={`vigencia-${tipo}-dia`}>Día</label>
                                                <select
                                                    id={`vigencia-${tipo}-dia`}
                                                    className="form-input"
                                                    value={r.dia}
                                                    onChange={(e) => update(tipo, { dia: Number(e.target.value) })}
                                                >
                                                    {Array.from({ length: diasDelMes(r.mes) }, (_, i) => (
                                                        <option key={i + 1} value={i + 1}>{i + 1}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="form-group">
                                                <label htmlFor={`vigencia-${tipo}-mes`}>Mes</label>
                                                <select
                                                    id={`vigencia-${tipo}-mes`}
                                                    className="form-input"
                                                    value={r.mes}
                                                    onChange={(e) => update(tipo, { mes: Number(e.target.value) })}
                                                >
                                                    {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    )}

                                    <span className="fed-field-preview">
                                        {describir(r)}
                                        {fin && <> · Un pago confirmado hoy vence el <strong>{fin}</strong></>}
                                    </span>
                                    {r.modo === 2 && (
                                        <span className="fed-field-preview">
                                            Si se renueva antes de vencer, se extiende hasta la misma fecha del año siguiente.
                                        </span>
                                    )}
                                </fieldset>
                            );
                        })}
                    </div>

                    {puedeEditar && (
                        <div className="fed-vigencia-footer">
                            <label className="fed-vigencia-check">
                                <input
                                    type="checkbox"
                                    checked={aplicar}
                                    disabled={saving}
                                    onChange={(e) => setAplicar(e.target.checked)}
                                />
                                <span>
                                    Aplicar también a las afiliaciones actuales
                                    <small>
                                        Se recalcula desde el inicio de cada afiliación o su último pago. Si no hay un pago registrado, se cuenta desde hoy.
                                        Las que ya superen el nuevo plazo quedarán vencidas. Sin marcar esta opción, los cambios se aplican a los próximos pagos.
                                    </small>
                                </span>
                            </label>
                            <Button type="submit" size="sm" isLoading={saving} disabled={saving}>
                                <Save size={16} /> Guardar vigencia
                            </Button>
                        </div>
                    )}
                </form>
            )}
        </Card>
    );
};

export default VigenciaAfiliaciones;
