import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { api } from '../../../services/api';
import Card from '../../../components/common/Card';
import Button from '../../../components/common/Button';
import FormField from '../../../components/forms/FormField';
import { Plus, Edit, Trash2, Search, Briefcase, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { useSort } from '../../../hooks/useSort';
import { getPersonNombre, getPersonApellido, PERSON_NAME_SORT_ACCESSORS } from '../../../utils/personName';
import { withFederationScope } from '../../../utils/apiHelpers';
import { useDevice } from '../../../hooks/useDevice';
import MobileCard from '../../../components/common/MobileCard';
import PageHeader from '../../../components/common/PageHeader';
import {
    getUsuarioFederacionId,
    getUsuarioNombre,
    getUsuarioRol,
    isDelegadoClubRole,
    mapAuthUserToDelegado,
} from '../../../utils/delegadoHelpers';

import notify from '../../../services/notify';
const DelegadosList = () => {
    const { isNative, isMobile } = useDevice();
    const isMobileView = isMobile || isNative;
    const { fedId } = useParams();
    const isSuperAdminView = Boolean(fedId);
    const backTo = isSuperAdminView ? `/superadmin/federacion/${fedId}` : '/dashboard';
    const [delegados, setDelegados] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const navigate = useNavigate();
    const location = useLocation();

    const handleEdit = (id) => {
        const base = isSuperAdminView ? `/superadmin/federacion/${fedId}/delegados` : '/dashboard/delegados';
        navigate(`${base}/editar/${id}`, { state: { returnPath: location.pathname } });
    };

    useEffect(() => {
        loadDelegados();
    }, [fedId]);

    const loadDelegados = async () => {
        try {
            setLoading(true);
            // El alta de delegados usa Auth/register (rol Club), no /DelegadoClub
            const data = await api.get(withFederationScope('/Auth/usuarios', fedId));
            const list = Array.isArray(data) ? data : [];
            const mapped = list
                .filter((u) => isDelegadoClubRole(getUsuarioRol(u)))
                .filter((u) => {
                    if (!fedId) return true;
                    return String(getUsuarioFederacionId(u)) === String(fedId);
                })
                .map(mapAuthUserToDelegado);
            setDelegados(mapped);
        } catch (error) {
            console.error('Error cargando delegados:', error);
            setDelegados([]);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (delegado) => {
        const id = delegado?.id || delegado?.idPersona || delegado?.IdPersona;
        const pid = delegado?.participanteId || delegado?.ParticipanteId || null;
        const nombre = delegado?.nombreCompleto || delegado?.nombrePersona || delegado?.NombrePersona || 'este delegado';
        if (window.confirm(`¿Estás seguro de eliminar a ${nombre} como delegado? Si también está registrado como atleta, su ficha deportiva se conservará intacta.`)) {
            try {
                try {
                    await api.delete(`/Usuario/${id}`);
                } catch {
                    await api.delete(`/Auth/usuarios/${id}`);
                }
                if (pid) {
                    await api.delete(`/DelegadoClub/${pid}`, { silentErrors: true }).catch(() => {});
                }
                loadDelegados();
            } catch (error) {
                console.error('Error eliminando delegado:', error);
                notify.error('Error al eliminar el delegado');
            }
        }
    };

    const delegadosFiltrados = delegados.filter((delegado) => {
        if (!searchTerm) return true;
        const search = searchTerm.toLowerCase();
        const nombre = getUsuarioNombre(delegado).toLowerCase();
        const club = (delegado.clubNombre || '').toLowerCase();
        return nombre.includes(search) || club.includes(search);
    });

    const { items: sortedDelegados, requestSort, sortConfig } = useSort(
        delegadosFiltrados,
        { key: null, direction: 'asc' },
        {
            ...PERSON_NAME_SORT_ACCESSORS,
            club: (d) => d.clubNombre || d.nombreClub || d.NombreClub || '',
            documento: (d) => d.dni || d.documento || d.Documento || '',
            email: (d) => d.email || d.Email || '',
        }
    );

    return (
        <div className={`page-container ${isMobileView ? 'mobile-view' : ''}`}>
            <PageHeader
                title={isMobileView ? 'Delegados' : 'Gestión de Delegados Club'}
                icon={Briefcase}
                backTo={backTo}
                backLabel={isSuperAdminView ? 'Dashboard federación' : 'Dashboard'}
                actions={(
                    <Button
                        onClick={() => {
                            const base = isSuperAdminView ? `/superadmin/federacion/${fedId}/delegados` : '/dashboard/delegados';
                            navigate(`${base}/nuevo`, { state: { returnPath: base } });
                        }}
                        variant="primary" icon={Plus}
                    >
                        {isMobileView ? 'Nuevo' : 'Nuevo Delegado'}
                    </Button>
                )}
            />

            <Card>
                <div className="filters-bar">
                    <FormField
                        icon={Search}
                        placeholder="Buscar..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        variant="dark-focused"
                    />
                </div>

                {isMobileView ? (
                    <div className="mobile-list-container">
                        {loading ? (
                            <p className="text-center">Cargando...</p>
                        ) : delegadosFiltrados.length === 0 ? (
                            <p className="text-center">No hay delegados registrados</p>
                        ) : (
                            delegadosFiltrados.map((delegado) => (
                                <MobileCard 
                                    key={delegado.participanteId ?? delegado.idPersona ?? delegado.IdPersona}
                                    title={delegado.nombreCompleto || delegado.nombrePersona || delegado.NombrePersona || '-'}
                                    subtitle={delegado.clubNombre || delegado.nombreClub || delegado.NombreClub || 'Agente Libre'}
                                    details={[
                                        { label: 'DNI', value: delegado.dni || delegado.documento || delegado.Documento || '-' },
                                        { label: 'Email', value: delegado.email || delegado.Email || '-' }
                                    ]}
                                    actions={
                                        <div className="flex gap-2">
                                            <Button variant="ghost" size="sm" icon={Edit} onClick={() => handleEdit(delegado.id || delegado.idPersona || delegado.IdPersona)} />
                                            <Button variant="ghost" size="sm" icon={Trash2} className="text-danger" onClick={() => handleDelete(delegado)} />
                                        </div>
                                    }
                                />
                            ))
                        )}
                    </div>
                ) : (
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
                                    <th className="sortable-header" onClick={() => requestSort('club')}>
                                        <div className="header-content">
                                            Club
                                            {sortConfig.key === 'club' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('documento')}>
                                        <div className="header-content">
                                            DNI
                                            {sortConfig.key === 'documento' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th className="sortable-header" onClick={() => requestSort('email')}>
                                        <div className="header-content">
                                            Email
                                            {sortConfig.key === 'email' ? (sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} className="opacity-30" />}
                                        </div>
                                    </th>
                                    <th>Teléfono</th>
                                    <th style={{ textAlign: 'center', width: '120px' }}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan="7" className="text-center">Cargando...</td></tr>
                                ) : delegados.length === 0 ? (
                                    <tr><td colSpan="7" className="text-center">No hay delegados registrados</td></tr>
                                ) : (
                                    (sortedDelegados.map((delegado) => {
                                        const nombre = getPersonNombre(delegado) || '-';
                                        const apellido = getPersonApellido(delegado) || '-';
                                        const club = delegado.clubNombre || delegado.nombreClub || delegado.NombreClub || 'Agente Libre';
                                        const dni = delegado.dni || delegado.documento || delegado.Documento || '-';
                                        const email = delegado.email || delegado.Email || '-';
                                        const tel = delegado.telefono || delegado.Telefono || '-';
                                        const id = delegado.id || delegado.idPersona || delegado.IdPersona;

                                        return (
                                            <tr key={id}>
                                                <td>{nombre}</td>
                                                <td>{apellido}</td>
                                                <td>{club}</td>
                                                <td>{dni}</td>
                                                <td>{email}</td>
                                                <td>{tel}</td>
                                                <td>
                                                    <div className="actions-cell">
                                                        <Button variant="ghost" size="sm" onClick={() => handleEdit(id)}>
                                                            <Edit size={18} />
                                                        </Button>
                                                        <Button variant="ghost" size="sm" className="text-danger" onClick={() => handleDelete(delegado)}>
                                                            <Trash2 size={18} />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    }))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </div>
    );
};

export default DelegadosList;
