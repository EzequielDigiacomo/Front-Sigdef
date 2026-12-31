import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { LogOut } from 'lucide-react';
import useUnreadMessages from '../../hooks/useUnreadMessages';
import usePendingTraspasos from '../../hooks/usePendingTraspasos';
import BrandLogos from './BrandLogos';
import NavLayoutToggle from './NavLayoutToggle';
import ThemeToggle from '../common/ThemeToggle';
import { getFederacionNavItems } from '../../config/federacionNavItems';
import './Sidebar.css';

const Sidebar = ({ isOpen, closeMobile, navLayout, onNavLayoutChange, showDesktopChrome = false }) => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { hasUnread, unreadCount } = useUnreadMessages(true);
    const { hasPending, pendingCount } = usePendingTraspasos(true);
    const navItems = getFederacionNavItems(user);

    const handleNavigation = (e, path) => {
        e.preventDefault();
        navigate(path);
        if (closeMobile) closeMobile();
    };

    const badgeCount = (item) => (item.badgeKind === 'traspasos' ? pendingCount : unreadCount);
    const badgeVisible = (item) => {
        if (!item.showBadge) return false;
        if (item.badgeKind === 'traspasos') return hasPending && pendingCount > 0;
        return hasUnread && unreadCount > 0;
    };

    return (
        <>
            <aside className={`sidebar glass-panel ${isOpen ? 'open' : ''}`}>
                <div className="sidebar-header">
                    <BrandLogos sigdef={<img src="/logo_full.png" alt="SIGDEF" className="sidebar-brand-logo" />} />
                    {showDesktopChrome && onNavLayoutChange && (
                        <div className="sidebar-header-actions">
                            <NavLayoutToggle layout={navLayout} onChange={onNavLayoutChange} />
                            <ThemeToggle />
                        </div>
                    )}
                </div>

                <nav className="sidebar-nav">
                    {navItems.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                            onClick={(e) => handleNavigation(e, item.path)}
                            end={item.exact}
                        >
                            <span className="nav-item-icon-wrap">
                                <item.icon size={20} />
                            </span>
                            <span className="nav-label">{item.label}</span>
                            {badgeVisible(item) && (
                                <span className="nav-unread-count" aria-label={`${badgeCount(item)} pendientes`}>
                                    {badgeCount(item) > 99 ? '99+' : badgeCount(item)}
                                </span>
                            )}
                        </NavLink>
                    ))}
                </nav>

                {showDesktopChrome && (
                    <div className="sidebar-footer">
                        <button type="button" className="sidebar-logout" onClick={logout}>
                            <LogOut size={18} />
                            Cerrar sesión
                        </button>
                    </div>
                )}
            </aside>
            {isOpen && <div className="sidebar-overlay" onClick={closeMobile}></div>}
        </>
    );
};

export default Sidebar;
