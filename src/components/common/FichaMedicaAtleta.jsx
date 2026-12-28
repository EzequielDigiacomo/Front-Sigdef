import React, { useEffect, useState } from 'react';
import { Eye, FileText } from 'lucide-react';
import { api } from '../../services/api';
import Modal from './Modal';
import Button from './Button';
import { getEstadoAptoLabel, getEstadoAptoColor } from '../../utils/enums';
import {
    normalizarDocumentos,
    ultimoApto,
    finAptoISO,
    formatCarga,
    formatDia,
    estadoAptoDesdeDocumento,
} from '../../utils/vigencia';
import './DocumentViewerModal.css';
import './FichaMedicaAtleta.css';

export const DOCUMENTOS_ACTUALIZADOS = 'sigdef:documentos-actualizados';

export const notificarDocumentosActualizados = () => {
    window.dispatchEvent(new Event(DOCUMENTOS_ACTUALIZADOS));
};

const isImageUrl = (url) =>
    !!url && (url.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp)(\?|#|$)/i.test(url) || /\/image\/upload\//i.test(url));

const isPdfUrl = (url) =>
    !!url && (url.startsWith('data:application/pdf') || /\.pdf(\?|#|$)/i.test(url));

const FichaMedicaAtleta = ({ personId, athlete, onLoaded }) => {
    const [doc, setDoc] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [preview, setPreview] = useState(false);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        const refresh = () => setReload((n) => n + 1);
        window.addEventListener(DOCUMENTOS_ACTUALIZADOS, refresh);
        return () => window.removeEventListener(DOCUMENTOS_ACTUALIZADOS, refresh);
    }, []);

    useEffect(() => {
        let cancelled = false;
        if (personId == null) {
            setDoc(null);
            setLoading(false);
            return undefined;
        }
        setLoading(true);
        setError(false);
        api.get(`/Documentacion/persona/${personId}`, { silentErrors: true, skipAudit: true })
            .then((res) => {
                if (cancelled) return;
                const actual = ultimoApto(normalizarDocumentos(res));
                setDoc(actual);
                if (onLoaded) onLoaded(actual);
            })
            .catch(() => {
                if (!cancelled) {
                    setDoc(null);
                    setError(true);
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [personId, reload]); // eslint-disable-line react-hooks/exhaustive-deps

    const url = doc?.urlArchivo || '';
    const imagen = isImageUrl(url);
    const pdf = isPdfUrl(url);
    const estado = estadoAptoDesdeDocumento(doc);

    return (
        <div className="ficha-medica-atleta">
            {loading ? (
                <span className="ficha-medica-muted">Cargando ficha médica...</span>
            ) : error ? (
                <div className="ficha-medica-muted">
                    No se pudo cargar la documentación médica.{' '}
                    <Button type="button" variant="ghost" size="sm" onClick={() => setReload((n) => n + 1)}>Reintentar</Button>
                </div>
            ) : doc ? (
                <div className="ficha-medica-grid">
                    <div>
                        <span className="ficha-medica-label">Fecha de carga</span>
                        <div className="ficha-medica-value">{formatCarga(doc.fechaCarga)}</div>
                    </div>
                    <div>
                        <span className="ficha-medica-label">Documento</span>
                        <div className="ficha-medica-doc">
                            {imagen && (
                                <button
                                    type="button"
                                    className="ficha-medica-thumb"
                                    onClick={() => setPreview(true)}
                                    aria-label="Ampliar imagen del apto médico"
                                >
                                    <img src={url} alt="Apto médico" />
                                </button>
                            )}
                            {url ? (
                                <Button type="button" variant="secondary" size="sm" icon={imagen ? Eye : FileText} onClick={() => setPreview(true)}>
                                    {imagen ? 'Ver imagen' : pdf ? 'Ver PDF' : 'Ver documento'}
                                </Button>
                            ) : (
                                <span className="ficha-medica-muted">Archivo no disponible</span>
                            )}
                        </div>
                    </div>
                    <div>
                        <span className="ficha-medica-label">Fin de vigencia</span>
                        <div className="ficha-medica-value ficha-medica-fin">
                            {formatDia(finAptoISO(doc.fechaCarga))}
                            {estado && (
                                <span className={`badge badge-${getEstadoAptoColor(estado)}`}>
                                    {getEstadoAptoLabel(estado)}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <span className="ficha-medica-muted">
                    {athlete?.presentoAptoMedico
                        ? `Apto médico registrado sin documento adjunto${athlete.fechaVencimientoApto ? `. Fin de vigencia: ${formatDia(athlete.fechaVencimientoApto)}` : '.'}`
                        : 'El atleta todavía no tiene cargado el documento del apto médico.'}
                </span>
            )}

            {preview && doc && (
                <Modal
                    isOpen={preview}
                    onClose={() => setPreview(false)}
                    title="Apto Médico"
                    size={imagen ? 'medium' : 'large'}
                    variant="document"
                >
                    <div className={`document-preview-container ${imagen ? 'is-image' : ''}`}>
                        {imagen ? (
                            <img src={url} alt="Apto médico" className="document-preview-image" />
                        ) : pdf ? (
                            <iframe src={url} className="document-preview-iframe" title="PDF del apto médico" />
                        ) : (
                            <div className="text-center p-8">
                                <FileText size={64} />
                                <p><a href={url} target="_blank" rel="noopener noreferrer">Abrir documento</a></p>
                            </div>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default FichaMedicaAtleta;
