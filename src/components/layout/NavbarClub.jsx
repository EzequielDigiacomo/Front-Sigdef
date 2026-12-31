import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { NavLink } from 'react-router-dom';
import { LogOut, User, Menu } from 'lucide-react';
import Button from '../common/Button';
import ThemeToggle from '../common/ThemeToggle';
import useUnreadMessages from '../../hooks/useUnreadMessages';
import usePendingTraspasos from '../../hooks/usePendingTraspasos';
import BrandLogos from './BrandLogos';
import NavLayoutToggle from './NavLayoutToggle';
import { CLUB_NAV_ITEMS } from '../../config/clubNavItems';
import './Navbar.css';

const NavbarClub = ({ toggleSidebar, hideSidebarToggle, hideNavLinks = false, navLayout, onNavLayoutChange }) => {
    const { user, logout } = useAuth();
    const { hasUnread, unreadCount } = useUnreadMessages(true);
    const { hasPending, pendingCount } = usePendingTraspasos(true);

    const badgeFor = (item) => {
        if (item.badgeKind === 'traspasos') return { count: pendingCount, show: hasPending };
        if (item.badgeKind === 'mensajes') return { count: unreadCount, show: hasUnread };
        return { count: 0, show: false };
    };

    return (
        <nav className="navbar glass-panel">
            <div className="navbar-left">
                {!hideSidebarToggle && (
                    <button className="menu-toggle" onClick={toggleSidebar} aria-label="Abrir menú">
                        <Menu size={24} color="var(--text-secondary)" />
                    </button>
                )}
                <BrandLogos sigdef={<h1 className="brand-logo text-gradient">SIGDEF</h1>} />
            </div>

            {!hideNavLinks && (
                <div className="navbar-center desktop-only">
                    <div className="nav-row">
                        {CLUB_NAV_ITEMS.map((item) => {
                            const badge = badgeFor(item);
                            const showCount = item.showBadge && badge.show && badge.count > 0;
                            return (
                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                                    title={item.label}
                                    end={item.exact}
                                >
                                    <span className="nav-label">{item.label}</span>
                                    {showCount && (
                                        <span className="nav-unread-dot" aria-label={`${badge.count} pendientes`}>
                                            {badge.count > 99 ? '99+' : badge.count}
                                        </span>
                                    )}
                                </NavLink>
                            );
                        })}
                    </div>
                </div>
            )}

            <div className="navbar-right">
                {onNavLayoutChange && (
                    <NavLayoutToggle layout={navLayout} onChange={onNavLayoutChange} />
                )}
                <ThemeToggle />
                <div className="user-info">
                    <span className="user-name">{user?.nombreCompleto || 'Usuario'}</span>
                    <div className="avatar">
                        <User size={20} />
                    </div>
                </div>
                <Button variant="ghost" size="sm" onClick={logout} title="Cerrar Sesión">
                    <LogOut size={18} />
                </Button>
            </div>
        </nav>
    );
};

export default NavbarClub;
