import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, RefreshCw, Search, ShieldCheck, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { useSort } from '../../../hooks/useSort';
import { getPersonNameParts, getPersonNombre, getPersonApellido, PERSON_NAME_SORT_ACCESSORS } from '../../../utils/personName';
import FichajeService from '../../../services/fichajeService';
import { api } from '../../../services/api';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import PageHeader from '../../../components/common/PageHeader';
import FormField from '../../../components/forms/FormField';
import {
    getEstadoFichajeLabel,
    getEstadoAptoLabel,
    getEstadoAptoColor,
    getEstadoPagoLabel,
    getCategoriaLabel,
} from '../../../utils/enums';
import { getClubId, withFederationScope } from '../../../utils/apiHelpers';

const normalize = (item) => {
    const parts = getPersonNameParts(item);
    return {
        id: item.participanteId ?? item.ParticipanteId,
        nombre: parts.nombre,
        apellido: parts.apellido,
        nombrePersona: item.nombrePersona ?? item.NombrePersona ?? `${parts.nombre} ${parts.apellido}`.trim(),
        documento: item.documento ?? item.Documento ?? '',
        club: item.nombreClub ?? item.NombreClub ?? '—',
        categoria: item.categoria ?? item.Categoria,
        estadoPago: item.estadoPago ?? item.EstadoPago,
        estadoFichaje: item.estadoFichaje ?? item.EstadoFichaje,
        estadoApto: item.estadoApto ?? item.EstadoApto,
        estaHabilitado: !!(item.estaHabilitado ?? item.EstaHabilitado),
        motivos: item.motivosBloqueo ?? item.MotivosBloqueo ?? [],
        vencimientoApto: item.fechaVencimientoApto ?? item.FechaVencimientoApto,
    };
};

const PadronHabilitados = ({ modo = 'admin' }) => {
    const { fedId } = useParams();
    const esAdmin = modo === 'admin';
    const backTo = fedId
        ? `/superadmin/federacion/${fedId}`
        : (esAdmin ? '/dashboard' : '/club');
    const [items, setItems] = useState([]);
    const [clubes, setClubes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [soloHabilitados, setSoloHabilitados] = useState(true);
    const [clubId, setClubId] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [alert, setAlert] = useState(null);
    const { items: sortedItems, requestSort, sortConfig } = useSort(
        items,
        { key: null, direction: 'asc' },
        PERSON_NAME_SORT_ACCESSORS
    );

    const showAlert = (type, message) => {
        setAlert({ type, message });
        setTimeout(() => setAlert(null), 3500);
    };

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const data = await FichajeService.getPadron({
                soloHabilitados,
                clubId: clubId || undefined,
                busqueda: busqueda.trim() || undefined,
                fedId,
            });
            setItems((Array.isArray(data) ? data : []).map(normalize));
        } catch (err) {
            showAlert('error', err.message || 'Error al cargar padrón.');
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [soloHabilitados, clubId, busqueda, fedId]);

    useEffect(() => {
        if (esAdmin) {
            api.get(withFederationScope('/Clubes', fedId))
                .catch(() => api.get(withFederationScope('/Club', fedId)))
                .then((data) => setClubes(Array.isArray(data) ? data : []))
                .catch(() => setClubes([]));
        }
    }, [esAdmin, fedId]);

    useEffect(() => {
        const t = setTimeout(load, busqueda ? 350 : 0);
        return () => clearTimeout(t);
    }, [load, busqueda]);

    const exportCsv = () => {
        if (sortedItems.length === 0) return;
        const headers = ['Nombre', 'Apellido', 'Documento', 'Club', 'Categoría', 'Pago', 'Fichaje', 'Apto', 'Habilitado', 'Motivos'];
        const rows = sortedItems.map((r) => [
            r.nombre,
            r.apellido,
            r.documento,
            r.club,
            getCategoriaLabel(r.categoria),
            getEstadoPagoLabel(r.estadoPago),
            getEstadoFichajeLabel(r.estadoFichaje),
            getEstadoAptoLabel(r.estadoApto),
            r.estaHabilitado ? 'Sí' : 'No',
            (r.motivos || []).join(' | '),
        ]);
        const csv = [headers, ...rows].map((row) => row.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `padron-${soloHabilitados ? 'habilitados' : 'completo'}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="page-container">
            <PageHeader
                title={esAdmin ? 'Padrón habilitados' : 'Mi plantel habilitado'}
                icon={ShieldCheck}
                backTo={backTo}
                backLabel={fedId ? 'Dashboard federación' : (esAdmin ? 'Dashboard' : 'Club')}
                actions={
                    <div style={{ display: 'flex', gap: 8 }}>
                        <Button variant="ghost" size="sm" onClick={load} disabled={loading}>
                            <RefreshCw size={16} /> Actualizar
                        </Button>
                        <Button size="sm" onClick={exportCsv} disabled={items.length === 0}>
                            <Download size={16} /> Exportar CSV
                        </Button>
                    </div>
                }
            />

            {alert && <div className={`traspasos-alert traspasos-alert--${alert.type}`}>{alert.message}</div>}

            <Card>
                <div className="filters-bar" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <FormField
                        icon={Search}
                        placeholder="Buscar..."
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                    />
                    {esAdmin && (
                        <select className="form-input" value={clubId} onChange={(e) => setClubId(e.target.value)} style={{ minWidth: 180 }}>
                            <option value="">Todos los clubes</option>
                            {clubes.map((c) => {
                                const cid = getClubId(c, { allowBareId: true });
                                return (
                                <option key={cid} value={cid}>
                                    {c.nombre ?? c.Nombre}
                                </option>
                                );
                            })}
                        </select>
                    )}
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.9rem' }}>
                        <input
                            type="checkbox"
                            checked={soloHabilitados}
                            onChange={(e) => setSoloHabilitados(e.target.checked)}
                        />
                        Solo habilitados
                    </label>
                </div>

                <div className="table-responsive" style={{ marginTop: '1rem' }}>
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
                                <th>Club</th>
                                <th>Categoría</th>
                                <th>Pago</th>
                                <th>Apto</th>
                                <th>Estado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="7" className="text-center">Cargando...</td></tr>
                            ) : sortedItems.length === 0 ? (
                                <tr>
                                    <td colSpan="7" className="text-center" style={{ padding: '1.5rem 1rem' }}>
                                        <div style={{ color: 'var(--text-secondary)', maxWidth: 520, margin: '0 auto' }}>
                                            {soloHabilitados ? (
                                                <>
                                                    <strong style={{ color: 'var(--text-primary)' }}>No hay atletas habilitados.</strong>
                                                    <p style={{ margin: '0.5rem 0 0', fontSize: '0.9rem' }}>
                                                        Aprobar el fichaje y marcar el pago no alcanza: también hace falta
                                                        apto médico vigente y la documentación completa (DNI/pasaporte y apto;
                                                        si es menor, autorización).
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSoloHabilitados(false)}
                                                        style={{
                                                            marginTop: '0.85rem',
                                                            background: 'transparent',
                                                            border: 'none',
                                                            color: 'var(--primary)',
                                                            cursor: 'pointer',
                                                            fontWeight: 600,
                                                            textDecoration: 'underline',
                                                        }}
                                                    >
                                                        Ver padrón completo (con motivos de bloqueo)
                                                    </button>
                                                </>
                                            ) : (
                                                <>Sin resultados para los filtros actuales.</>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ) : sortedItems.map((row) => (
                                <tr key={row.id}>
                                    <td>
                                        <strong>{getPersonNombre(row) || '—'}</strong>
                                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{row.documento}</div>
                                        {!row.estaHabilitado && row.motivos?.length > 0 && (
                                            <div style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>{row.motivos.join(' · ')}</div>
                                        )}
                                    </td>
                                    <td><strong>{getPersonApellido(row) || '—'}</strong></td>
                                    <td>{row.club}</td>
                                    <td>{getCategoriaLabel(row.categoria)}</td>
                                    <td>{getEstadoPagoLabel(row.estadoPago)}</td>
                                    <td>
                                        <span className={`badge badge-${getEstadoAptoColor(row.estadoApto)}`}>
                                            {getEstadoAptoLabel(row.estadoApto)}
                                        </span>
                                    </td>
                                    <td>
                                        <span className={`badge badge-${row.estaHabilitado ? 'success' : 'secondary'}`}>
                                            {row.estaHabilitado ? 'Habilitado' : 'No habilitado'}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
};

export default PadronHabilitados;
