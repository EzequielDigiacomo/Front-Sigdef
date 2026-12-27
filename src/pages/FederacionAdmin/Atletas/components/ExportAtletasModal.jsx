import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
    Building2,
    Check,
    Download,
    FileSpreadsheet,
    Filter,
    Layers,
    RotateCcw,
    Search,
    Tag,
} from 'lucide-react';
import Modal from '../../../../components/common/Modal';
import Button from '../../../../components/common/Button';
import { api } from '../../../../services/api';
import notify from '../../../../services/notify';
import { withFederationScope } from '../../../../utils/apiHelpers';
import {
    CATEGORIA_MAP,
    getCategoriaLabel,
    getEstadoPagoLabel,
} from '../../../../utils/enums';
import { calcEdad } from '../../../../components/common/TutorStatusCell';
import { getPersonNameParts } from '../../../../utils/personName';
import './ExportAtletasModal.css';

const AGENTE_LIBRE_KEY = '__AGENTE_LIBRE__';
const SIN_CATEGORIA_LABEL = 'Sin categoría';

const FICHAJE_LABELS = {
    0: 'Pendiente',
    1: 'Observado',
    2: 'Aprobado',
    3: 'Rechazado',
    4: 'Baja',
};

const APTO_LABELS = {
    Vigente: 'Vigente',
    PorVencer: 'Por vencer',
    Vencido: 'Vencido',
    Faltante: 'Faltante',
    SinVencimientoInformado: 'Sin vencimiento',
};

const resolveCategoriaLabel = (a) => {
    const nombre = (a?.categoriaNombre ?? a?.CategoriaNombre ?? '').toString().trim();
    if (nombre) return nombre;

    const rawCat = a?.categoria ?? a?.Categoria;
    if (rawCat != null && rawCat !== '' && Number(rawCat) !== 0) {
        const label = getCategoriaLabel(rawCat);
        if (label && label !== '-' && label !== 'Desconocida') return label;
    }

    const rawCatId = a?.categoriaId ?? a?.CategoriaId;
    if (rawCatId != null && Number(rawCatId) !== 0) {
        const label = getCategoriaLabel(rawCatId);
        if (label && label !== '-' && label !== 'Desconocida') return label;
    }

    return SIN_CATEGORIA_LABEL;
};

const normalizeForExport = (a) => {
    const p = a?.participante ?? a?.Participante ?? null;
    const clubObj = a?.club ?? a?.Club ?? null;

    const idClubRaw = a?.idClub ?? a?.IdClub ?? clubObj?.idClub ?? clubObj?.IdClub ?? null;
    const idClub = idClubRaw != null && Number(idClubRaw) > 0 ? Number(idClubRaw) : null;
    const clubKey = idClub ? String(idClub) : AGENTE_LIBRE_KEY;
    const nombreClub =
        clubObj?.nombre ??
        clubObj?.Nombre ??
        a?.nombreClub ??
        a?.NombreClub ??
        (idClub ? `Club #${idClub}` : 'Agente Libre');

    const nombrePersona = p
        ? `${p.nombre ?? p.Nombre ?? ''} ${p.apellido ?? p.Apellido ?? ''}`.trim()
        : (a?.nombrePersona ?? a?.NombrePersona ?? '-');

    const documento = p?.documento ?? p?.Documento ?? p?.dni ?? p?.Dni ?? a?.documento ?? a?.Documento ?? '-';
    const fechaNacimiento = p?.fechaNacimiento ?? p?.FechaNacimiento ?? a?.fechaNacimiento ?? a?.FechaNacimiento ?? null;
    const edad =
        a?.edad != null && Number(a.edad) >= 0 && Number(a.edad) <= 120
            ? Number(a.edad)
            : calcEdad(fechaNacimiento);

    const tutoresArr = Array.isArray(a?.tutores ?? a?.Tutores) ? (a?.tutores ?? a?.Tutores) : [];
    const tutorInfo = a?.tutorInfo ?? a?.TutorInfo ?? null;
    let tutorLabel = '-';
    if (tutoresArr.length > 0) {
        tutorLabel = tutoresArr
            .map((t) => t?.nombreTutor ?? t?.NombreTutor ?? '')
            .filter(Boolean)
            .join(' / ') || '-';
    } else if (tutorInfo) {
        tutorLabel = `${tutorInfo.nombre ?? tutorInfo.Nombre ?? ''} ${tutorInfo.apellido ?? tutorInfo.Apellido ?? ''}`.trim() || '-';
    }

    const categoriaLabel = resolveCategoriaLabel(a);
    const categoriaKey = categoriaLabel.toLowerCase();

    return {
        id: a?.participanteId ?? a?.ParticipanteId ?? a?.idPersona ?? a?.IdPersona,
        nombrePersona: nombrePersona || '-',
        documento: String(documento || '-'),
        fechaNacimiento,
        edad: edad ?? '-',
        email: p?.email ?? p?.Email ?? a?.email ?? '-',
        telefono: p?.telefono ?? p?.Telefono ?? a?.telefono ?? '-',
        direccion: p?.direccion ?? p?.Direccion ?? a?.direccion ?? '-',
        idClub,
        clubKey,
        nombreClub,
        categoriaKey,
        categoriaLabel,
        perteneceSeleccion: Boolean(a?.perteneceSeleccion ?? a?.PerteneceSeleccion),
        estadoPago: Number(a?.estadoPago ?? a?.EstadoPago ?? 0),
        estadoFichaje: Number(a?.estadoFichaje ?? a?.EstadoFichaje ?? 0),
        estaHabilitado: Boolean(a?.estaHabilitado ?? a?.EstaHabilitado),
        estadoApto: a?.estadoApto ?? a?.EstadoApto ?? 'Faltante',
        fechaVencimientoApto: a?.fechaVencimientoApto ?? a?.FechaVencimientoApto ?? null,
        fechaCreacion: a?.fechaCreacion ?? a?.FechaCreacion ?? null,
        tutorLabel,
    };
};

const formatDateAR = (value) => {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('es-AR');
};

const sanitizeSheetName = (rawName, usedNames) => {
    const cleaned = (rawName || 'Hoja')
        .toString()
        .replace(/[\\/?*[\]:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 31) || 'Hoja';

    let candidate = cleaned;
    let suffix = 2;
    while (usedNames.has(candidate.toLowerCase())) {
        const tail = ` (${suffix})`;
        candidate = `${cleaned.slice(0, 31 - tail.length)}${tail}`;
        suffix += 1;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
};

const sanitizeFileSegment = (text) =>
    (text || '')
        .toString()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 30);

const buildWorksheet = (rows) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    if (rows.length > 0) {
        const keys = Object.keys(rows[0]);
        ws['!cols'] = keys.map((key) => {
            const maxLen = rows.reduce((acc, r) => {
                const len = String(r[key] ?? '').length;
                return Math.max(acc, len);
            }, key.length);
            return { wch: Math.min(Math.max(maxLen + 3, 10), 42) };
        });
    }
    return ws;
};

const ExportAtletasModal = ({
    isOpen,
    onClose,
    fedId,
    clubs = [],
    initialIncludeBaja = false,
}) => {
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [allAtletas, setAllAtletas] = useState([]);

    // Filtros principales (multi-selección)
    const [selectedCategories, setSelectedCategories] = useState([]); // array de categoriaKey; vacío = todas
    const [selectedClubs, setSelectedClubs] = useState([]); // array de clubKey; vacío = todos
    const [clubSearch, setClubSearch] = useState('');

    // Filtros secundarios
    const [estadoPagoFilter, setEstadoPagoFilter] = useState('all');
    const [estadoFichajeFilter, setEstadoFichajeFilter] = useState('all');
    const [seleccionFilter, setSeleccionFilter] = useState('all');
    const [soloHabilitados, setSoloHabilitados] = useState(false);
    const [incluirDadosDeBaja, setIncluirDadosDeBaja] = useState(initialIncludeBaja);

    // Opciones de exportación
    const [sheetMode, setSheetMode] = useState('single'); // 'single' | 'byClub' | 'byCategory'
    const [includeContacto, setIncludeContacto] = useState(true);
    const [includeEstadoSalud, setIncludeEstadoSalud] = useState(true);

    useEffect(() => {
        if (isOpen) {
            setIncluirDadosDeBaja(initialIncludeBaja);
        }
    }, [isOpen, initialIncludeBaja]);

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;

        const fetchAll = async () => {
            setLoading(true);
            try {
                const raw = await api.get(
                    withFederationScope(`/Atleta?incluirDadosDeBaja=${incluirDadosDeBaja}`, fedId)
                );
                if (cancelled) return;
                const list = Array.isArray(raw) ? raw : (raw?.data || []);
                setAllAtletas(list.map(normalizeForExport));
            } catch (err) {
                console.error('Error cargando atletas para exportar:', err);
                if (!cancelled) {
                    notify.error('No se pudieron cargar los atletas para exportar.');
                    setAllAtletas([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchAll();
        return () => {
            cancelled = true;
        };
    }, [isOpen, fedId, incluirDadosDeBaja]);

    // Opciones de categorías (orden estándar + dinámicas del padrón)
    const categoryOptions = useMemo(() => {
        const standardOrder = Object.values(CATEGORIA_MAP);
        const map = new Map();

        allAtletas.forEach((a) => {
            const existing = map.get(a.categoriaKey);
            if (existing) {
                existing.count += 1;
            } else {
                map.set(a.categoriaKey, {
                    key: a.categoriaKey,
                    label: a.categoriaLabel,
                    count: 1,
                });
            }
        });

        const list = Array.from(map.values());
        list.sort((a, b) => {
            if (a.label === SIN_CATEGORIA_LABEL) return 1;
            if (b.label === SIN_CATEGORIA_LABEL) return -1;
            const idxA = standardOrder.findIndex((s) => s.toLowerCase() === a.key);
            const idxB = standardOrder.findIndex((s) => s.toLowerCase() === b.key);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.label.localeCompare(b.label, 'es');
        });
        return list;
    }, [allAtletas]);

    // Opciones de clubes (catálogo + los presentes en atletas + Agente Libre)
    const clubOptions = useMemo(() => {
        const map = new Map();

        (clubs || []).forEach((c) => {
            const id = c?.idClub ?? c?.IdClub;
            if (id != null) {
                map.set(String(id), {
                    key: String(id),
                    label: c?.nombre ?? c?.Nombre ?? `Club #${id}`,
                    count: 0,
                });
            }
        });

        allAtletas.forEach((a) => {
            const existing = map.get(a.clubKey);
            if (existing) {
                existing.count += 1;
            } else {
                map.set(a.clubKey, {
                    key: a.clubKey,
                    label: a.nombreClub,
                    count: 1,
                });
            }
        });

        const list = Array.from(map.values());
        list.sort((a, b) => {
            if (a.key === AGENTE_LIBRE_KEY) return 1;
            if (b.key === AGENTE_LIBRE_KEY) return -1;
            return a.label.localeCompare(b.label, 'es');
        });
        return list;
    }, [clubs, allAtletas]);

    const visibleClubOptions = useMemo(() => {
        const q = clubSearch.trim().toLowerCase();
        if (!q) return clubOptions;
        return clubOptions.filter((c) => c.label.toLowerCase().includes(q));
    }, [clubOptions, clubSearch]);

    // Filtrado final en vivo
    const filteredAtletas = useMemo(() => {
        return allAtletas
            .filter((a) => {
                if (selectedCategories.length > 0 && !selectedCategories.includes(a.categoriaKey)) {
                    return false;
                }
                if (selectedClubs.length > 0 && !selectedClubs.includes(a.clubKey)) {
                    return false;
                }
                if (estadoPagoFilter !== 'all' && a.estadoPago !== Number(estadoPagoFilter)) {
                    return false;
                }
                if (estadoFichajeFilter !== 'all' && a.estadoFichaje !== Number(estadoFichajeFilter)) {
                    return false;
                }
                if (seleccionFilter === 'yes' && !a.perteneceSeleccion) {
                    return false;
                }
                if (seleccionFilter === 'no' && a.perteneceSeleccion) {
                    return false;
                }
                if (soloHabilitados && !a.estaHabilitado) {
                    return false;
                }
                return true;
            })
            .sort((a, b) => {
                const clubCmp = a.nombreClub.localeCompare(b.nombreClub, 'es');
                if (clubCmp !== 0) return clubCmp;
                const catCmp = a.categoriaLabel.localeCompare(b.categoriaLabel, 'es');
                if (catCmp !== 0) return catCmp;
                return a.nombrePersona.localeCompare(b.nombrePersona, 'es');
            });
    }, [
        allAtletas,
        selectedCategories,
        selectedClubs,
        estadoPagoFilter,
        estadoFichajeFilter,
        seleccionFilter,
        soloHabilitados,
    ]);

    const toggleCategory = (key) => {
        setSelectedCategories((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const toggleClub = (key) => {
        setSelectedClubs((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const handleResetFilters = () => {
        setSelectedCategories([]);
        setSelectedClubs([]);
        setClubSearch('');
        setEstadoPagoFilter('all');
        setEstadoFichajeFilter('all');
        setSeleccionFilter('all');
        setSoloHabilitados(false);
    };

    const mapAtletaRow = (a) => {
        const { nombre, apellido } = getPersonNameParts(a);
        const row = {
            'Nombre': nombre || '-',
            'Apellido': apellido || '-',
            'DNI': a.documento,
            'Fecha Nacimiento': formatDateAR(a.fechaNacimiento),
            'Edad': a.edad,
            'Club': a.nombreClub,
            'Categoría': a.categoriaLabel,
        };

        if (includeContacto) {
            row['Email'] = a.email || '-';
            row['Teléfono'] = a.telefono || '-';
            row['Dirección'] = a.direccion || '-';
        }

        row['Tutor'] = a.tutorLabel;
        row['Selección'] = a.perteneceSeleccion ? 'Sí' : 'No';
        row['Estado Pago'] = getEstadoPagoLabel(a.estadoPago);

        if (includeEstadoSalud) {
            row['Estado Fichaje'] = FICHAJE_LABELS[a.estadoFichaje] ?? '-';
            row['Habilitado'] = a.estaHabilitado ? 'Sí' : 'No';
            row['Apto Médico'] = APTO_LABELS[a.estadoApto] ?? a.estadoApto ?? '-';
            row['Vencimiento Apto'] = formatDateAR(a.fechaVencimientoApto);
        }

        row['Fecha Alta'] = formatDateAR(a.fechaCreacion);
        return row;
    };

    const handleExport = () => {
        if (filteredAtletas.length === 0) {
            notify.warning('No hay atletas que coincidan con los filtros seleccionados.');
            return;
        }

        setExporting(true);
        try {
            const wb = XLSX.utils.book_new();
            const usedNames = new Set();

            if (sheetMode === 'byClub') {
                const groups = new Map();
                filteredAtletas.forEach((a) => {
                    if (!groups.has(a.nombreClub)) groups.set(a.nombreClub, []);
                    groups.get(a.nombreClub).push(a);
                });
                Array.from(groups.entries())
                    .sort(([a], [b]) => a.localeCompare(b, 'es'))
                    .forEach(([clubName, list]) => {
                        const ws = buildWorksheet(list.map(mapAtletaRow));
                        XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(clubName, usedNames));
                    });
            } else if (sheetMode === 'byCategory') {
                const groups = new Map();
                filteredAtletas.forEach((a) => {
                    if (!groups.has(a.categoriaLabel)) groups.set(a.categoriaLabel, []);
                    groups.get(a.categoriaLabel).push(a);
                });
                Array.from(groups.entries())
                    .sort(([a], [b]) => a.localeCompare(b, 'es'))
                    .forEach(([catName, list]) => {
                        const ws = buildWorksheet(list.map(mapAtletaRow));
                        XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(catName, usedNames));
                    });
            } else {
                const ws = buildWorksheet(filteredAtletas.map(mapAtletaRow));
                XLSX.utils.book_append_sheet(wb, ws, 'Atletas');
            }

            // Nombre descriptivo del archivo
            const dateStamp = new Date().toISOString().slice(0, 10);
            const parts = ['Atletas'];

            if (selectedClubs.length === 1) {
                const c = clubOptions.find((x) => x.key === selectedClubs[0]);
                if (c) parts.push(sanitizeFileSegment(c.label));
            } else if (selectedClubs.length > 1) {
                parts.push(`${selectedClubs.length}Clubes`);
            }

            if (selectedCategories.length === 1) {
                const cat = categoryOptions.find((x) => x.key === selectedCategories[0]);
                if (cat) parts.push(sanitizeFileSegment(cat.label));
            } else if (selectedCategories.length > 1) {
                parts.push(`${selectedCategories.length}Categorias`);
            }

            parts.push(dateStamp);
            const fileName = `${parts.filter(Boolean).join('_')}.xlsx`;

            XLSX.writeFile(wb, fileName);
            notify.success(`Excel exportado con ${filteredAtletas.length} atleta${filteredAtletas.length === 1 ? '' : 's'}.`);
            onClose();
        } catch (err) {
            console.error('Error generando Excel:', err);
            notify.error('Ocurrió un error al generar el archivo Excel.');
        } finally {
            setExporting(false);
        }
    };

    const hasActiveFilters =
        selectedCategories.length > 0 ||
        selectedClubs.length > 0 ||
        estadoPagoFilter !== 'all' ||
        estadoFichajeFilter !== 'all' ||
        seleccionFilter !== 'all' ||
        soloHabilitados;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Exportar Atletas a Excel"
            size="large"
            footer={
                <div className="export-modal-footer">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleResetFilters}
                        disabled={!hasActiveFilters || loading}
                    >
                        <RotateCcw size={15} /> Limpiar filtros
                    </Button>
                    <div className="export-modal-footer-right">
                        <Button variant="secondary" onClick={onClose} disabled={exporting}>
                            Cancelar
                        </Button>
                        <Button
                            variant="primary"
                            onClick={handleExport}
                            disabled={loading || exporting || filteredAtletas.length === 0}
                            isLoading={exporting}
                        >
                            <Download size={17} /> Exportar ({filteredAtletas.length})
                        </Button>
                    </div>
                </div>
            }
        >
            <div className="export-modal-body">
                {loading ? (
                    <div className="export-loading-state">
                        <FileSpreadsheet size={32} />
                        <span>Cargando listado completo de atletas...</span>
                    </div>
                ) : (
                    <>
                        {/* Resumen en vivo */}
                        <div className="export-summary-banner">
                            <div className="export-summary-count">
                                <span className="export-summary-number">{filteredAtletas.length}</span>
                                <span className="export-summary-text">
                                    de {allAtletas.length} atletas se incluirán en el Excel
                                </span>
                            </div>
                            <div className="export-summary-pills">
                                <span className={`export-active-pill ${selectedCategories.length === 0 ? 'neutral' : ''}`}>
                                    <Tag size={12} />
                                    {selectedCategories.length === 0
                                        ? 'Todas las categorías'
                                        : `${selectedCategories.length} categoría${selectedCategories.length === 1 ? '' : 's'}`}
                                </span>
                                <span className={`export-active-pill ${selectedClubs.length === 0 ? 'neutral' : ''}`}>
                                    <Building2 size={12} />
                                    {selectedClubs.length === 0
                                        ? 'Todos los clubes'
                                        : `${selectedClubs.length} club${selectedClubs.length === 1 ? '' : 'es'}`}
                                </span>
                            </div>
                        </div>

                        {/* Filtros multi-selección: Categorías y Clubes */}
                        <div className="export-grid">
                            {/* Categorías */}
                            <div className="export-section">
                                <div className="export-section-header">
                                    <h4 className="export-section-title">
                                        <Tag size={16} /> Categorías
                                        {selectedCategories.length > 0 && (
                                            <span className="export-section-badge">{selectedCategories.length}</span>
                                        )}
                                    </h4>
                                    <div className="export-section-actions">
                                        <button
                                            type="button"
                                            className="export-link-btn"
                                            onClick={() => setSelectedCategories(categoryOptions.map((c) => c.key))}
                                            disabled={categoryOptions.length === 0 || selectedCategories.length === categoryOptions.length}
                                        >
                                            Todas
                                        </button>
                                        <button
                                            type="button"
                                            className="export-link-btn"
                                            onClick={() => setSelectedCategories([])}
                                            disabled={selectedCategories.length === 0}
                                        >
                                            Limpiar
                                        </button>
                                    </div>
                                </div>

                                {categoryOptions.length === 0 ? (
                                    <div className="export-empty-hint">No hay categorías disponibles</div>
                                ) : (
                                    <div className="export-chips-list">
                                        {categoryOptions.map((cat) => {
                                            const active = selectedCategories.includes(cat.key);
                                            return (
                                                <button
                                                    key={cat.key}
                                                    type="button"
                                                    className={`export-chip ${active ? 'selected' : ''}`}
                                                    onClick={() => toggleCategory(cat.key)}
                                                >
                                                    {active && <Check size={13} />}
                                                    <span>{cat.label}</span>
                                                    <span className="export-chip-count">{cat.count}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Clubes */}
                            <div className="export-section">
                                <div className="export-section-header">
                                    <h4 className="export-section-title">
                                        <Building2 size={16} /> Clubes
                                        {selectedClubs.length > 0 && (
                                            <span className="export-section-badge">{selectedClubs.length}</span>
                                        )}
                                    </h4>
                                    <div className="export-section-actions">
                                        <button
                                            type="button"
                                            className="export-link-btn"
                                            onClick={() => setSelectedClubs(clubOptions.map((c) => c.key))}
                                            disabled={clubOptions.length === 0 || selectedClubs.length === clubOptions.length}
                                        >
                                            Todos
                                        </button>
                                        <button
                                            type="button"
                                            className="export-link-btn"
                                            onClick={() => setSelectedClubs([])}
                                            disabled={selectedClubs.length === 0}
                                        >
                                            Limpiar
                                        </button>
                                    </div>
                                </div>

                                <div className="export-search-input-wrap">
                                    <Search size={14} className="export-search-icon" />
                                    <input
                                        type="text"
                                        className="export-search-input"
                                        placeholder="Buscar club..."
                                        value={clubSearch}
                                        onChange={(e) => setClubSearch(e.target.value)}
                                    />
                                </div>

                                {visibleClubOptions.length === 0 ? (
                                    <div className="export-empty-hint">No se encontraron clubes</div>
                                ) : (
                                    <div className="export-club-list">
                                        {visibleClubOptions.map((club) => {
                                            const active = selectedClubs.includes(club.key);
                                            return (
                                                <label
                                                    key={club.key}
                                                    className={`export-club-item ${active ? 'selected' : ''}`}
                                                >
                                                    <span className="export-club-item-left">
                                                        <input
                                                            type="checkbox"
                                                            checked={active}
                                                            onChange={() => toggleClub(club.key)}
                                                        />
                                                        <span className="export-club-name" title={club.label}>
                                                            {club.label}
                                                        </span>
                                                    </span>
                                                    <span className="export-club-count">{club.count}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Filtros adicionales */}
                        <div className="export-section">
                            <div className="export-section-header">
                                <h4 className="export-section-title">
                                    <Filter size={16} /> Filtros adicionales
                                </h4>
                            </div>

                            <div className="export-extra-filters">
                                <div className="export-field">
                                    <label htmlFor="export-estado-pago">Estado de pago</label>
                                    <select
                                        id="export-estado-pago"
                                        className="form-input"
                                        value={estadoPagoFilter}
                                        onChange={(e) => setEstadoPagoFilter(e.target.value)}
                                    >
                                        <option value="all">Todos</option>
                                        <option value="1">Pagado</option>
                                        <option value="0">Pendiente</option>
                                        <option value="2">Vencido</option>
                                        <option value="3">Parcial</option>
                                    </select>
                                </div>

                                <div className="export-field">
                                    <label htmlFor="export-estado-fichaje">Estado de fichaje</label>
                                    <select
                                        id="export-estado-fichaje"
                                        className="form-input"
                                        value={estadoFichajeFilter}
                                        onChange={(e) => setEstadoFichajeFilter(e.target.value)}
                                    >
                                        <option value="all">Todos</option>
                                        <option value="2">Aprobado</option>
                                        <option value="0">Pendiente</option>
                                        <option value="1">Observado</option>
                                        <option value="3">Rechazado</option>
                                        {incluirDadosDeBaja && <option value="4">Dado de baja</option>}
                                    </select>
                                </div>

                                <div className="export-field">
                                    <label htmlFor="export-seleccion">Selección</label>
                                    <select
                                        id="export-seleccion"
                                        className="form-input"
                                        value={seleccionFilter}
                                        onChange={(e) => setSeleccionFilter(e.target.value)}
                                    >
                                        <option value="all">Todos</option>
                                        <option value="yes">Solo Selección</option>
                                        <option value="no">No Selección</option>
                                    </select>
                                </div>
                            </div>

                            <div className="export-options-row">
                                <label className="export-checkbox-label">
                                    <input
                                        type="checkbox"
                                        checked={soloHabilitados}
                                        onChange={(e) => setSoloHabilitados(e.target.checked)}
                                    />
                                    Solo atletas habilitados
                                </label>
                                <label className="export-checkbox-label">
                                    <input
                                        type="checkbox"
                                        checked={incluirDadosDeBaja}
                                        onChange={(e) => {
                                            const checked = e.target.checked;
                                            setIncluirDadosDeBaja(checked);
                                            if (!checked && estadoFichajeFilter === '4') {
                                                setEstadoFichajeFilter('all');
                                            }
                                        }}
                                    />
                                    Incluir dados de baja
                                </label>
                            </div>
                        </div>

                        {/* Formato y columnas del Excel */}
                        <div className="export-section">
                            <div className="export-section-header">
                                <h4 className="export-section-title">
                                    <Layers size={16} /> Organización y columnas del archivo
                                </h4>
                            </div>

                            <div className="export-sheet-modes">
                                <button
                                    type="button"
                                    className={`export-sheet-mode-btn ${sheetMode === 'single' ? 'active' : ''}`}
                                    onClick={() => setSheetMode('single')}
                                >
                                    Una sola hoja (todos juntos)
                                </button>
                                <button
                                    type="button"
                                    className={`export-sheet-mode-btn ${sheetMode === 'byClub' ? 'active' : ''}`}
                                    onClick={() => setSheetMode('byClub')}
                                >
                                    Una hoja por Club
                                </button>
                                <button
                                    type="button"
                                    className={`export-sheet-mode-btn ${sheetMode === 'byCategory' ? 'active' : ''}`}
                                    onClick={() => setSheetMode('byCategory')}
                                >
                                    Una hoja por Categoría
                                </button>
                            </div>

                            <div className="export-options-row">
                                <label className="export-checkbox-label">
                                    <input
                                        type="checkbox"
                                        checked={includeContacto}
                                        onChange={(e) => setIncludeContacto(e.target.checked)}
                                    />
                                    Incluir contacto (Email, Teléfono, Dirección)
                                </label>
                                <label className="export-checkbox-label">
                                    <input
                                        type="checkbox"
                                        checked={includeEstadoSalud}
                                        onChange={(e) => setIncludeEstadoSalud(e.target.checked)}
                                    />
                                    Incluir fichaje, habilitación y apto médico
                                </label>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
};

export default ExportAtletasModal;
