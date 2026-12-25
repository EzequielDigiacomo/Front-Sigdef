import React, { useEffect, useState } from 'react';
import ConfirmationModal from './ConfirmationModal';
import { subscribeNotify } from '../../services/notify';

const NotifyHost = () => {
    const [queue, setQueue] = useState([]);

    useEffect(() => subscribeNotify((payload) => {
        setQueue((prev) => [...prev, payload]);
    }), []);

    const current = queue[0];
    const close = () => setQueue((prev) => prev.slice(1));

    return (
        <ConfirmationModal
            isOpen={!!current}
            onClose={close}
            onConfirm={close}
            title={current?.title}
            message={current?.message}
            type={current?.type}
            confirmText="Aceptar"
            showCancel={false}
        />
    );
};

export default NotifyHost;
