import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const SidebarContext = createContext(null);

const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 420;
const DEFAULT_SIDEBAR_WIDTH = 272;

export const SidebarProvider = ({ children }) => {
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        try {
            const saved = localStorage.getItem('portalSidebarOpen');
            return saved !== null ? saved === 'true' : true;
        } catch {
            return true;
        }
    });

    const [sidebarWidth, setSidebarWidthState] = useState(() => {
        try {
            const saved = Number(localStorage.getItem('portalSidebarWidth'));
            if (!Number.isNaN(saved) && saved >= MIN_SIDEBAR_WIDTH && saved <= MAX_SIDEBAR_WIDTH) {
                return saved;
            }
        } catch {}
        return DEFAULT_SIDEBAR_WIDTH;
    });

    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [isDesktop, setIsDesktop] = useState(() => {
        if (typeof window === 'undefined') return true;
        return window.innerWidth >= 1024;
    });

    useEffect(() => {
        const handleResize = () => {
            const desktopNow = window.innerWidth >= 1024;
            setIsDesktop(desktopNow);
            if (desktopNow) {
                setIsMobileOpen(false);
            }
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        try {
            localStorage.setItem('portalSidebarOpen', String(isSidebarOpen));
        } catch {}
    }, [isSidebarOpen]);

    const setSidebarWidth = useCallback((nextWidth) => {
        const clamped = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(nextWidth)));
        setSidebarWidthState(clamped);
        try {
            localStorage.setItem('portalSidebarWidth', String(clamped));
        } catch {}
    }, []);

    const resetSidebarWidth = useCallback(() => {
        setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
    }, [setSidebarWidth]);

    const toggleSidebar = useCallback(() => {
        if (isDesktop) {
            setIsSidebarOpen(prev => !prev);
        } else {
            setIsMobileOpen(prev => !prev);
        }
    }, [isDesktop]);

    return (
        <SidebarContext.Provider
            value={{
                isSidebarOpen,
                setIsSidebarOpen,
                sidebarWidth,
                setSidebarWidth,
                resetSidebarWidth,
                isMobileOpen,
                setIsMobileOpen,
                isResizing,
                setIsResizing,
                isDesktop,
                toggleSidebar,
                minWidth: MIN_SIDEBAR_WIDTH,
                maxWidth: MAX_SIDEBAR_WIDTH,
                defaultWidth: DEFAULT_SIDEBAR_WIDTH,
            }}
        >
            {children}
        </SidebarContext.Provider>
    );
};

export const useSidebar = () => {
    const ctx = useContext(SidebarContext);
    if (!ctx) {
        return {
            isSidebarOpen: true,
            setIsSidebarOpen: () => {},
            sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
            setSidebarWidth: () => {},
            resetSidebarWidth: () => {},
            isMobileOpen: false,
            setIsMobileOpen: () => {},
            isResizing: false,
            setIsResizing: () => {},
            isDesktop: true,
            toggleSidebar: () => {},
            minWidth: MIN_SIDEBAR_WIDTH,
            maxWidth: MAX_SIDEBAR_WIDTH,
            defaultWidth: DEFAULT_SIDEBAR_WIDTH,
        };
    }
    return ctx;
};

export default SidebarContext;
