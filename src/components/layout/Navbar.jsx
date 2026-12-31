import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { NavLink } from 'react-router-dom';
import { LogOut, User, Menu, LayoutDashboard, Shield, Users, Award, UserCheck, DollarSign, Trophy, KeyRound, Briefcase, Mail, ArrowRightLeft, ShieldCheck, ClipboardList } from 'lucide-react';
import Button from '../common/Button';
import ThemeToggle from '../common/ThemeToggle';
import useUnreadMessages from '../../hooks/useUnreadMessages';
import usePendingTraspasos from '../../hooks/usePendingTraspasos';
import BrandLogos from './BrandLogos';
import './Navbar.css';

const Navbar = ({ toggleSidebar, hideSidebarToggle }) => {
    const { user, logout } = useAuth();
    const { hasUnread, unreadCount } = useUnreadMessages(true);
    const { hasPending, pendingCount } = usePendingTraspasos(true);

    const navItems = [
        { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
        { icon: Shield, label: 'Clubes', path: '/dashboard/clubes' },
        { icon: Users, label: 'Atletas', path: '/dashboard/atletas' },
        { icon: ClipboardList, label: 'Solicitudes', path: '/dashboard/solicitudes' },
        { icon: ShieldCheck, label: 'Padrón', path: '/dashboard/padron' },
        { icon: ArrowRightLeft, label: 'Traspasos', path: '/dashboard/traspasos', showBadge: true, badgeCount: pendingCount, hasBadge: hasPending },
        { icon: Award, label: 'Entrenadores', path: '/dashboard/entrenadores' },
        { icon: Trophy, label: 'Selecciones', path: '/dashboard/selecciones' },
        { icon: Briefcase, label: 'Delegados Club', path: '/dashboard/delegados' },
        { icon: UserCheck, label: 'Tutores', path: '/dashboard/tutores' },
        { icon: DollarSign, label: 'Pagos', path: '/dashboard/pagos' },
        { icon: Mail, label: 'Mensajes', path: '/dashboard/mensajes', showBadge: true },
        { icon: Trophy, label: 'Federación', path: '/dashboard/federacion' },
    ];

    if (user?.role === 'FEDERACION') {
        navItems.push({ icon: KeyRound, label: 'Logins & Usuarios', path: '/dashboard/usuarios' });
    }

    return (
        <nav className="navbar glass-panel">
            <div className="navbar-left">
                {!hideSidebarToggle && (
                    <button className="menu-toggle" onClick={toggleSidebar}>
                        <Menu size={24} color="var(--text-secondary)" />
                    </button>
                )}
                <BrandLogos sigdef={<img src="/logo_full.png" alt="SIGDEF Logo" className="brand-logo-img" />} />
            </div>

            <div className="navbar-center desktop-only">
                <div className="nav-row">
                    {navItems.slice(0, 8).map((item) => {
                        const badgeCount = item.badgeCount ?? unreadCount;
                        const showCount = item.showBadge && (item.hasBadge ?? hasUnread) && badgeCount > 0;
                        return (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                                title={item.label}
                                end={item.path === '/dashboard'}
                            >
                                <span className="nav-label">{item.label}</span>
                                {showCount && (
                                    <span className="nav-unread-dot" aria-label={`${badgeCount} pendientes`}>
                                        {badgeCount > 99 ? '99+' : badgeCount}
                                    </span>
                                )}
                            </NavLink>
                        );
                    })}
                </div>
                <div className="nav-row">
                    {navItems.slice(8).map((item) => {
                        const badgeCount = item.badgeCount ?? unreadCount;
                        const showCount = item.showBadge && (item.hasBadge ?? hasUnread) && badgeCount > 0;
                        return (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                                title={item.label}
                            >
                                <span className="nav-label">{item.label}</span>
                                {showCount && (
                                    <span className="nav-unread-dot" aria-label={`${badgeCount} pendientes`}>
                                        {badgeCount > 99 ? '99+' : badgeCount}
                                    </span>
                                )}
                            </NavLink>
                        );
                    })}
                </div>
            </div>

            <div className="navbar-right">
                <ThemeToggle />
                <div className="user-info">
                    <span className="user-name">{user?.nombre || 'Usuario'}</span>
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

export default Navbar;
