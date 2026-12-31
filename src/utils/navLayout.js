const STORAGE_KEY = 'sigdef_nav_layout';

export const NAV_LAYOUT_SIDEBAR = 'sidebar';
export const NAV_LAYOUT_NAVBAR = 'navbar';

export const readNavLayout = (fallback = NAV_LAYOUT_NAVBAR) => {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored === NAV_LAYOUT_SIDEBAR || stored === NAV_LAYOUT_NAVBAR) return stored;
    } catch {
        /* ignore */
    }
    return fallback;
};

export const saveNavLayout = (layout) => {
    try {
        localStorage.setItem(STORAGE_KEY, layout);
    } catch {
        /* ignore */
    }
};
