import { afterEach, describe, expect, it, vi } from 'vitest';
import notify, { subscribeNotify } from './notify';

describe('notify', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('envía el aviso a los suscriptores con el tipo de modal correcto', () => {
        const listener = vi.fn();
        const unsubscribe = subscribeNotify(listener);

        notify.error('Falló el guardado');
        notify.success('Guardado');
        notify.warning('Completá el campo');

        expect(listener).toHaveBeenNthCalledWith(1, { type: 'danger', title: 'Ocurrió un error', message: 'Falló el guardado' });
        expect(listener).toHaveBeenNthCalledWith(2, { type: 'success', title: 'Listo', message: 'Guardado' });
        expect(listener).toHaveBeenNthCalledWith(3, { type: 'info', title: 'Atención', message: 'Completá el campo' });

        unsubscribe();
    });

    it('deja de avisar después de desuscribirse y usa alert como respaldo', () => {
        const alertSpy = vi.fn();
        vi.stubGlobal('window', { alert: alertSpy });
        const listener = vi.fn();
        const unsubscribe = subscribeNotify(listener);
        unsubscribe();

        notify.error('Sin host montado');

        expect(listener).not.toHaveBeenCalled();
        expect(alertSpy).toHaveBeenCalledWith('Sin host montado');
    });
});
