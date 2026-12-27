import { useState, useMemo } from 'react';

/**
 * Hook para manejar el ordenamiento de datos en tablas
 * @param {Array} items - Los datos a ordenar
 * @param {Object} initialConfig - Configuración inicial { key, direction }
 * @param {Object} customAccessors - Mapa opcional { [key]: (row) => valorOrdenable }
 */
export const useSort = (items = [], initialConfig = { key: null, direction: 'asc' }, customAccessors = {}) => {
    const [sortConfig, setSortConfig] = useState(initialConfig);

    const sortedItems = useMemo(() => {
        let sortableItems = [...items];
        if (sortConfig.key !== null) {
            const accessor = customAccessors?.[sortConfig.key];
            sortableItems.sort((a, b) => {
                let aValue = accessor ? accessor(a) : a[sortConfig.key];
                let bValue = accessor ? accessor(b) : b[sortConfig.key];

                // Manejo de valores nulos o indefinidos
                if (aValue === null || aValue === undefined) aValue = '';
                if (bValue === null || bValue === undefined) bValue = '';

                // Si son strings, usar localeCompare en español para orden alfabético correcto
                if (typeof aValue === 'string' && typeof bValue === 'string') {
                    return sortConfig.direction === 'asc'
                        ? aValue.localeCompare(bValue, 'es', { sensitivity: 'base' })
                        : bValue.localeCompare(aValue, 'es', { sensitivity: 'base' });
                }

                // Si son números o fechas
                if (aValue < bValue) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [items, sortConfig, customAccessors]);

    const requestSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    return { items: sortedItems, requestSort, sortConfig };
};
