import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import Navbar from '../Navbar';
import { useSidebar } from '../../context/SidebarContext';

const GuideLayout = () => {
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user'));
    const { isSidebarOpen, sidebarWidth, isDesktop, isResizing } = useSidebar();

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/');
    };

    if (!user) {
        return <div className="p-8 text-center text-slate-400">Loading user data...</div>;
    }

    const mainStyle = {
        paddingLeft: isDesktop && isSidebarOpen ? `${sidebarWidth}px` : '0px',
        transition: isResizing ? 'none' : 'padding-left 240ms cubic-bezier(0.16, 1, 0.3, 1)'
    };

    return (
        <div className="min-h-screen bg-[#0b1120]">
            <Navbar user={user} onLogout={handleLogout} />
            <main style={mainStyle} className="min-h-[calc(100vh-4rem)]">
                <div className="p-4 sm:p-6 lg:p-8">
                    <Outlet />
                </div>
            </main>
        </div>
    );
};

export default GuideLayout;
