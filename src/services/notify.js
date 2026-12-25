const listeners = new Set();

const emit = (payload) => {
    if (listeners.size === 0) {
        window.alert(payload.message);
        return;
    }
    listeners.forEach((listener) => listener(payload));
};

export const subscribeNotify = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const notify = {
    error: (message, title = 'Ocurrió un error') => emit({ type: 'danger', title, message }),
    warning: (message, title = 'Atención') => emit({ type: 'info', title, message }),
    info: (message, title = 'Información') => emit({ type: 'info', title, message }),
    success: (message, title = 'Listo') => emit({ type: 'success', title, message }),
};

export default notify;
