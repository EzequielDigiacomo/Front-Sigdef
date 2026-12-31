import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import MobileNavBar from './MobileNavBar';
import GlobalSearch from '../common/GlobalSearch';
import { useDevice } from '../../hooks/useDevice';
import { useAuth } from '../../context/AuthContext';
import { warmupApi } from '../../services/api';
import { NAV_LAYOUT_NAVBAR, NAV_LAYOUT_SIDEBAR, readNavLayout, saveNavLayout } from '../../utils/navLayout';
import './MainLayout.css';

const MainLayout = () => {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [navLayout, setNavLayout] = useState(() => readNavLayout(NAV_LAYOUT_NAVBAR));
    const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);
    const { isNative } = useDevice();
    const { user } = useAuth();
    const sidebarMode = !isNative && navLayout === NAV_LAYOUT_SIDEBAR;

    React.useEffect(() => {
        if (user) warmupApi(user);
    }, [user?.idFederacion, user?.federacionId]);

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth <= 768);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    const handleNavLayoutChange = (next) => {
        setNavLayout(next);
        saveNavLayout(next);
        setSidebarOpen(false);
    };

    const desktopSidebar = sidebarMode && !isMobile;

    return (
        <div className={`app-container ${isNative ? 'is-mobile' : ''} ${desktopSidebar ? 'nav-mode-sidebar' : ''}`}>
            {!isNative && (
                <div className="sidebar-wrapper">
                    <Sidebar
                        isOpen={sidebarOpen || desktopSidebar}
                        closeMobile={() => setSidebarOpen(false)}
                        navLayout={navLayout}
                        onNavLayoutChange={handleNavLayoutChange}
                        showDesktopChrome={desktopSidebar}
                    />
                </div>
            )}
            <div className={`main-content ${isNative ? 'full-width' : ''}`}>
                {(!desktopSidebar || isNative) && (
                    <Navbar
                        toggleSidebar={() => setSidebarOpen(!sidebarOpen)}
                        hideSidebarToggle={isNative || desktopSidebar}
                        hideNavLinks={desktopSidebar}
                        navLayout={navLayout}
                        onNavLayoutChange={isNative ? undefined : handleNavLayoutChange}
                    />
                )}
                <main className="page-content container">
                    <Outlet />
                </main>

                {isNative && (
                    <>
                        <MobileNavBar 
                            role={user?.role} 
                            onSearchClick={() => setSearchOpen(true)} 
                        />
                        <GlobalSearch 
                            isOpen={searchOpen} 
                            onClose={() => setSearchOpen(false)} 
                            role={user?.role}
                        />
                    </>
                )}

                <footer className="footer">
                    <p>&copy; {new Date().getFullYear()} SIGDEF — Gestión Adm. de Federaciones</p>
                </footer>
            </div>
        </div>
    );
};

export default MainLayout;
