import React, { useEffect, useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarIcon,
  LockIcon,
  UserIcon,
  UsersIcon,
  LogoutIcon,
  RefreshIcon,
  LayersIcon,
  ClockIcon,
  CheckCircleIcon,
  SparklesIcon,
  MailIcon,
  KeyIcon,
  ShieldCheckIcon
} from './ui/Icons';
import { useSidebar } from '../context/SidebarContext';

const Navbar = ({ user, onLogout, activeProgramme }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const {
        isSidebarOpen,
        setIsSidebarOpen,
        sidebarWidth,
        setSidebarWidth,
        resetSidebarWidth,
        isMobileOpen,
        setIsMobileOpen,
        isResizing,
        setIsResizing,
        toggleSidebar,
    } = useSidebar();

    const [openDropdown, setOpenDropdown] = useState(null);

    useEffect(() => {
        setOpenDropdown(null);
    }, [user?.role, activeProgramme]);

    const handleLogout = () => {
        setOpenDropdown(null);
        onLogout();
        navigate('/');
    };

    // Drag resize handlers for adjustable desktop left sidebar
    const startResizing = useCallback((e) => {
        e.preventDefault();
        setIsResizing(true);
    }, [setIsResizing]);

    useEffect(() => {
        if (!isResizing) return;

        const onMouseMove = (e) => {
            setSidebarWidth(e.clientX);
        };

        const onMouseUp = () => {
            setIsResizing(false);
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';

        return () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        };
    }, [isResizing, setSidebarWidth, setIsResizing]);

    const sessionMatch = location.pathname.match(/\/session\/([^/]+)/);
    const isOnSessionSwitchPage = user?.role === 'admin' && (
        location.pathname === '/admin-dashboard' ||
        location.pathname === '/admin-dashboard/' ||
        location.pathname === '/admin-dashboard/guide-me'
    );
    const storedSessionId = localStorage.getItem('selectedSessionId');
    const effectiveSessionId = sessionMatch ? sessionMatch[1] : (!isOnSessionSwitchPage ? storedSessionId : null);
    const hasActiveAdminSession = user?.role === 'admin' && Boolean(effectiveSessionId) && !isOnSessionSwitchPage;

    const clearAdminSessionContext = () => {
        localStorage.removeItem('selectedSessionId');
        localStorage.removeItem('selectedSessionName');
        localStorage.removeItem('isSessionReadOnly');
    };

    const getNavGroups = () => {
        switch (user?.role) {
            case 'student':
                return [
                    {
                        title: '',
                        items: [
                            { label: 'Dashboard', path: '/student-dashboard', exact: true, icon: LayersIcon },
                            { label: 'Team Formation', path: '/student-dashboard/team', icon: UsersIcon },
                            { label: 'My Team', path: '/student-dashboard/my-team', icon: UsersIcon },
                            { label: 'Guide Requests', path: '/student-dashboard/guide-requests', icon: UserIcon },
                            { label: 'My Panel', path: '/student-dashboard/my-panel', icon: LayersIcon },
                            { label: 'Review Schedules', path: '/student-dashboard/review-schedules', icon: CalendarIcon },
                            { label: 'Project Uploads', path: '/student-dashboard/final-report', icon: LayersIcon },
                            { label: 'Announcements', path: '/student-dashboard/coordinator-instructions', icon: MailIcon },
                            { label: 'Guide Me', path: '/student-dashboard/guide-me', icon: ShieldCheckIcon }
                        ]
                    }
                ];

            case 'guide':
                return [
                    {
                        title: '',
                        items: [
                            { label: 'Guide Dashboard', path: '/guide-dashboard', exact: true, icon: LayersIcon },
                            { label: 'My Teams', path: '/guide-dashboard/my-teams', icon: UsersIcon },
                            { label: 'Team Attendance', path: '/guide-dashboard/attendance', icon: ClockIcon },
                            { label: 'Student Requests', path: '/guide-dashboard/requests', icon: UserIcon },
                            { label: 'Review Schedules', path: '/guide-dashboard/review-schedules', icon: CalendarIcon },
                            { label: 'Mark Teams', path: '/guide-dashboard/mark-teams', icon: CheckCircleIcon },
                            { label: 'Announcements', path: '/guide-dashboard/announcements', icon: MailIcon },
                            { label: 'Final Uploads', path: '/guide-dashboard/final-reports', icon: LayersIcon },
                            { label: 'Guide Me', path: '/guide-dashboard/guide-me', icon: ShieldCheckIcon }
                        ]
                    }
                ];

            case 'panel': {
                const panelItems = [
                    { label: 'Dashboard', path: '/panel-dashboard', exact: true, icon: LayersIcon },
                    { label: 'Assigned Teams', path: '/panel-dashboard/assigned-teams', icon: UsersIcon },
                    { label: 'Review Attendance', path: '/panel-dashboard/upload-attendance', icon: ClockIcon }
                ];
                if (user.memberType === 'external' || user.memberType === 'internal') {
                    panelItems.push({ label: 'Review Schedules', path: '/panel-dashboard/review-schedules', icon: CalendarIcon });
                }
                panelItems.push(
                    { label: 'Mark Teams', path: '/panel-dashboard/mark-teams', icon: CheckCircleIcon },
                    { label: 'Guide Me', path: '/panel-dashboard/guide-me', icon: ShieldCheckIcon }
                );
                return [{ title: '', items: panelItems }];
            }

            case 'admin': {
                const groups = [];
                const globalBase = effectiveSessionId
                    ? `/admin-dashboard/session/${effectiveSessionId}/global-management`
                    : '/admin-dashboard/global-management';

                if (activeProgramme) {
                    const prefix = `/admin-dashboard/programme/${encodeURIComponent(activeProgramme)}`;
                    groups.push({
                        title: `Programme · ${activeProgramme}`,
                        items: [
                            { label: 'Student Registration', path: `${prefix}/user-management`, icon: UserIcon },
                            {
                                label: 'Settings',
                                path: `${prefix}/admin-settings?section=guide-selection`,
                                basePath: `${prefix}/admin-settings`,
                                icon: KeyIcon,
                                subItems: [
                                    { label: 'Guide Selection', path: `${prefix}/admin-settings?section=guide-selection`, defaultForBase: true },
                                    { label: 'Team Size', path: `${prefix}/admin-settings?section=team-size` },
                                    { label: 'Reviews & Viva', path: `${prefix}/admin-settings?section=reviews` }
                                ]
                            },
                            { label: 'Review Panels', path: `${prefix}/review-panels`, icon: LayersIcon },
                            { label: 'Panel Allocations', path: `${prefix}/allocations`, icon: UsersIcon },
                            { label: 'Review Attendance', path: `${prefix}/upload-attendance`, icon: ClockIcon },
                            { label: 'Student Attendance', path: `${prefix}/view-attendance`, icon: ClockIcon },
                            { label: 'Schedules', path: `${prefix}/manage-review-schedules`, icon: CalendarIcon },
                            { label: 'Guide Me', path: `${prefix}/guide-me`, icon: ShieldCheckIcon }
                        ]
                    });
                } else {
                    groups.push({
                        title: 'Session Control',
                        items: [
                            { label: 'All Sessions', path: '/admin-dashboard', exact: true, icon: CalendarIcon, clearSession: true },
                            ...(hasActiveAdminSession
                                ? [{ label: 'Session Programmes', path: `/admin-dashboard/session/${effectiveSessionId}`, exact: true, icon: LayersIcon }]
                                : []),
                            { label: 'Guide Me', path: activeProgramme ? `${`/admin-dashboard/programme/${encodeURIComponent(activeProgramme)}`}/guide-me` : '/admin-dashboard/guide-me', icon: ShieldCheckIcon }
                        ]
                    });
                }

                // Admin Global Management: displayed ONLY when an admin has chosen a specific session (1-to-1 relation)
                if (hasActiveAdminSession) {
                    groups.push({
                        title: 'Global Management',
                        items: [
                            {
                                label: 'Global Settings',
                                path: `${globalBase}?section=faculty`,
                                basePath: globalBase,
                                icon: SparklesIcon,
                                subItems: [
                                    { label: 'Faculty & Designation Limits', path: `${globalBase}?section=faculty`, defaultForBase: true },
                                    { label: 'Programs Offered', path: `${globalBase}?section=programmes` }
                                ]
                            }
                        ]
                    });
                }

                return groups;
            }

            case 'assistant coordinator':
            case 'coordinator':
                return [
                    {
                        title: '',
                        items: [
                            { label: 'Overview Dashboard', path: '/coordinator-dashboard/dashboard', icon: LayersIcon },
                            { label: 'Project Attendance', path: '/coordinator-dashboard/project-attendance', icon: ClockIcon },
                            { label: 'Assigned Teams', path: '/coordinator-dashboard/assigned-teams', icon: UsersIcon },
                            { label: 'Review Schedule', path: '/coordinator-dashboard/review-schedule', icon: CalendarIcon },
                            { label: 'Viva Panel Formation', path: '/coordinator-dashboard/viva-panel-formation', icon: UserIcon },
                            { label: 'Marking Scheme', path: '/coordinator-dashboard/marking-scheme', icon: CheckCircleIcon },
                            {
                                label: 'Student Uploads',
                                path: '/coordinator-dashboard/materials?section=settings',
                                basePath: '/coordinator-dashboard/materials',
                                icon: LayersIcon,
                                subItems: [
                                    { label: 'Submission Settings', path: '/coordinator-dashboard/materials?section=settings', defaultForBase: true },
                                    { label: 'Team Uploads', path: '/coordinator-dashboard/materials?section=uploads' }
                                ]
                            },
                            { label: 'Letter Generation', path: '/coordinator-dashboard/letter-generation', icon: SparklesIcon },
                            { label: 'Review Attendance', path: '/coordinator-dashboard/upload-attendance', icon: ClockIcon },
                            { label: 'Downloads', path: '/coordinator-dashboard/downloads', icon: LayersIcon },
                            { label: 'Faculty Registration', path: '/coordinator-dashboard/registration', icon: KeyIcon },
                            { label: 'Broadcasts', path: '/coordinator-dashboard/instruction-template', icon: MailIcon },
                            { label: 'Guide Me', path: '/coordinator-dashboard/guide-me', icon: ShieldCheckIcon }
                        ]
                    }
                ];

            default:
                return [];
        }
    };

    let userRoleText = '';
    let displayPanelsSelect = false;
    let displayActivePanelName = false;
    let coordinatorPanels = [];
    let activePanelId = '';
    let activePanelName = '';

    if (user) {
        if (user.role === 'admin') {
            userRoleText = activeProgramme ? `Admin · ${activeProgramme}` : 'System Administrator';
        } else if (['guide', 'panel', 'coordinator', 'assistant coordinator'].includes(user.role)) {
            const displayProg = user.programme || 'B.E. CSE';
            const roleLabel = user.role === 'panel'
                ? 'Panel Member'
                : user.role === 'assistant coordinator'
                    ? 'Assistant Coordinator'
                    : user.role.charAt(0).toUpperCase() + user.role.slice(1);
            userRoleText = `${roleLabel} (${displayProg})`;

            if (['coordinator', 'assistant coordinator', 'panel'].includes(user.role)) {
                try {
                    coordinatorPanels = JSON.parse(localStorage.getItem('coordinatorPanels') || '[]');
                    activePanelId = localStorage.getItem('selectedPanelId') || '';
                    activePanelName = localStorage.getItem('selectedPanelName') || '';
                    if (coordinatorPanels.length > 1) {
                        displayPanelsSelect = true;
                    } else if (coordinatorPanels.length === 1 || activePanelName) {
                        displayActivePanelName = true;
                        if (!activePanelName && coordinatorPanels[0]?.name) {
                            activePanelName = coordinatorPanels[0].name;
                        }
                    }
                } catch (e) {
                    console.warn(e);
                }
            }
        } else if (user.role === 'student') {
            userRoleText = `Student (${user.programme || 'Academic Portal'})`;
        }
    }

    const sessionName = user?.role === 'admin'
        ? (hasActiveAdminSession ? (localStorage.getItem('selectedSessionName') || 'Selected Session') : 'No Session Selected')
        : (localStorage.getItem('selectedSessionName') || 'Current Session');
    const isReadOnly = localStorage.getItem('isSessionReadOnly') === 'true';
    const navGroups = getNavGroups();

    const getHomePath = () => {
        if (user?.role === 'admin') return '/admin-dashboard';
        if (user?.role === 'student') return '/student-dashboard';
        if (user?.role === 'coordinator' || user?.role === 'assistant coordinator') return '/coordinator-dashboard';
        if (user?.role === 'guide') return '/guide-dashboard';
        if (user?.role === 'panel') return '/panel-dashboard';
        return '/';
    };

    const isItemActive = (item) => {
        const [itemPathname, itemSearch] = item.path.split('?');
        if (item.basePath) {
            return location.pathname === item.basePath || location.pathname.startsWith(`${item.basePath}/`);
        }
        if (itemSearch) {
            if (location.pathname === itemPathname && location.search === `?${itemSearch}`) return true;
            if (item.defaultForBase && location.pathname === itemPathname && !location.search) return true;
            return false;
        }
        if (item.exact) {
            return location.pathname === itemPathname || location.pathname === `${itemPathname}/`;
        }
        return location.pathname === itemPathname || location.pathname.startsWith(`${itemPathname}/`);
    };

    const renderSidebarInner = () => (
        <div
            className="flex flex-col h-full justify-between bg-[#0f172a] text-slate-100"
            style={{ width: `${sidebarWidth}px`, minWidth: `${sidebarWidth}px` }}
        >
            {/* Sidebar Compact Control Bar + User Profile Capsule */}
            <div className="p-4 pt-3 border-b border-[#1e2d48]">
                <div className="flex items-center justify-end mb-2 px-1">
                    <button
                        type="button"
                        onClick={() => {
                            setIsSidebarOpen(false);
                            setIsMobileOpen(false);
                        }}
                        title="Collapse Sidebar"
                        aria-label="Close Sidebar"
                        className="p-1 rounded text-slate-400 hover:text-blue-300 hover:bg-[#1e2d4a] transition"
                    >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                        </svg>
                    </button>
                </div>

                <div className="p-3.5 rounded-xl bg-[#162238] border border-[#243554] space-y-2.5">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-blue-600/25 border border-blue-500/40 text-blue-300 flex items-center justify-center font-bold text-xs flex-shrink-0">
                            {user?.name ? user.name.slice(0, 2).toUpperCase() : (user?.role?.slice(0, 2).toUpperCase() || 'PR')}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-100 truncate">
                                {user?.name || user?.username || 'Authenticated User'}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                                {user?.username || ''}
                            </div>
                        </div>
                    </div>

                    <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                            <span className="truncate">{userRoleText}</span>
                        </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#243554] text-[11px] text-slate-300">
                        <div className="flex items-center gap-1.5 truncate">
                            <CalendarIcon className="w-3.5 h-3.5 flex-shrink-0 text-blue-400" />
                            <span className="truncate">{sessionName}</span>
                        </div>
                        {isReadOnly && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                <LockIcon className="w-2.5 h-2.5" />
                                Read
                            </span>
                        )}
                    </div>

                    {/* Panel Switcher for Multi-panel Coordinators, or Static Active Panel for Single-panel Coordinators */}
                    {displayPanelsSelect ? (
                        <div className="pt-2 border-t border-[#243554]">
                            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                                Active Panel
                            </label>
                            <select
                                value={activePanelId}
                                onChange={(e) => {
                                    const panelId = e.target.value;
                                    const selectedPanel = coordinatorPanels.find(p => p._id === panelId);
                                    if (selectedPanel) {
                                        localStorage.setItem('selectedPanelId', selectedPanel._id);
                                        localStorage.setItem('selectedPanelName', selectedPanel.name);
                                        window.location.reload();
                                    }
                                }}
                                className="w-full text-xs px-2.5 py-1.5 border border-[#2c4166] rounded-lg bg-[#0d1526] text-slate-100 font-semibold focus:outline-none focus:border-blue-500"
                            >
                                {coordinatorPanels.map(p => (
                                    <option key={p._id} value={p._id}>{p.name}</option>
                                ))}
                            </select>
                        </div>
                    ) : displayActivePanelName && activePanelName ? (
                        <div className="pt-2 border-t border-[#243554]">
                            <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                                Active Panel
                            </span>
                            <div
                                className="w-full text-xs px-2.5 py-1.5 border border-[#2c4166] rounded-lg bg-[#0d1526] text-slate-100 font-semibold truncate"
                                title={activePanelName}
                            >
                                {activePanelName}
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>

            {/* Scrollable Navigation Rail (Zero "NAVIGATION" text & Zero Arrowmarks) */}
            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5 sidebar-scroll">
                {navGroups.map((group, gIdx) => (
                    <div key={group.title || `group-${gIdx}`} className="space-y-1">
                        {group.title && (
                            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 px-3 pb-1">
                                {group.title}
                            </div>
                        )}
                        {group.items.map((item) => {
                            const Icon = item.icon || LayersIcon;
                            const isActive = isItemActive(item);
                            const hasActiveSub = Array.isArray(item.subItems) && item.subItems.some(sub => isItemActive(sub));
                            const highlight = isActive || hasActiveSub;

                            const hasSubItems = Array.isArray(item.subItems) && item.subItems.length > 0;
                            const isExpanded = hasSubItems && openDropdown === item.label;
                            const showSubItems = hasSubItems && isExpanded;

                            return (
                                <div key={item.path} className="space-y-0.5">
                                    <button
                                        onClick={() => {
                                            if (hasSubItems) {
                                                const nextOpen = openDropdown === item.label ? null : item.label;
                                                setOpenDropdown(nextOpen);
                                                if (nextOpen && item.basePath && !(location.pathname === item.basePath || location.pathname.startsWith(`${item.basePath}/`))) {
                                                    navigate(item.path);
                                                    setIsMobileOpen(false);
                                                }
                                                return;
                                            }
                                            if (item.clearSession) {
                                                clearAdminSessionContext();
                                            }
                                            setOpenDropdown(null);
                                            navigate(item.path);
                                            setIsMobileOpen(false);
                                        }}
                                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all duration-150 text-left ${
                                            highlight
                                                ? 'bg-[#1e2d4a] text-white font-semibold border-l-[3px] border-blue-500 shadow-sm'
                                                : 'text-slate-300 hover:text-white hover:bg-[#162238] border-l-[3px] border-transparent'
                                        }`}
                                    >
                                        <Icon className={`w-4 h-4 flex-shrink-0 transition-colors ${highlight ? 'text-blue-400' : 'text-slate-400'}`} />
                                        <span className="truncate flex-1">{item.label}</span>
                                        {hasSubItems && (
                                            <svg
                                                className={`w-3.5 h-3.5 flex-shrink-0 ml-auto transition-transform duration-150 ${
                                                    isExpanded ? 'rotate-90 text-blue-300' : 'rotate-0 text-slate-400'
                                                }`}
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                                strokeWidth={2.2}
                                                aria-hidden="true"
                                            >
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                            </svg>
                                        )}
                                    </button>

                                    {/* Sub-items (clicking strictly selects that sub-section) */}
                                    {showSubItems && (
                                        <div className="ml-6 pl-2.5 border-l border-[#1e2d48] space-y-0.5 py-0.5">
                                            {item.subItems.map((sub) => {
                                                const subActive = isItemActive(sub);
                                                return (
                                                    <button
                                                        key={sub.path}
                                                        onClick={() => {
                                                            navigate(sub.path);
                                                            setIsMobileOpen(false);
                                                        }}
                                                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] transition-all text-left ${
                                                            subActive
                                                                ? 'text-blue-300 bg-blue-500/15 font-semibold'
                                                                : 'text-slate-400 hover:text-slate-100 hover:bg-[#162238]'
                                                        }`}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${subActive ? 'bg-blue-400' : 'bg-slate-600'}`} />
                                                        <span className="truncate">{sub.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>

            {/* Bottom Dock Controls */}
            <div className="p-3.5 border-t border-[#1e2d48] bg-[#0b1120] space-y-2">
                {['guide', 'panel', 'coordinator', 'assistant coordinator'].includes(user?.role) && (
                    <button
                        onClick={() => {
                            setOpenDropdown(null);
                            navigate('/role-selection');
                            setIsMobileOpen(false);
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-[#162238] hover:bg-[#1e2d4a] border border-[#243554] transition"
                    >
                        <RefreshIcon className="w-3.5 h-3.5 text-blue-400" />
                        <span>Switch Role</span>
                    </button>
                )}

                {user?.role === 'admin' && activeProgramme && (
                    <button
                        onClick={() => {
                            setOpenDropdown(null);
                            const sid = localStorage.getItem('selectedSessionId');
                            navigate(sid ? `/admin-dashboard/session/${sid}` : '/admin-dashboard');
                            setIsMobileOpen(false);
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-[#162238] hover:bg-[#1e2d4a] border border-[#243554] transition"
                    >
                        <LayersIcon className="w-3.5 h-3.5 text-blue-400" />
                        <span>Switch Programme</span>
                    </button>
                )}

                {user?.role === 'admin' && !isOnSessionSwitchPage && (
                    <button
                        onClick={() => {
                            setOpenDropdown(null);
                            clearAdminSessionContext();
                            navigate('/admin-dashboard');
                            setIsMobileOpen(false);
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-[#162238] hover:bg-[#1e2d4a] border border-[#243554] transition"
                    >
                        <CalendarIcon className="w-3.5 h-3.5 text-blue-400" />
                        <span>Switch Session</span>
                    </button>
                )}

                <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition"
                >
                    <LogoutIcon className="w-3.5 h-3.5 text-rose-400" />
                    <span>Sign Out</span>
                </button>
            </div>
        </div>
    );

    return (
        <>
            {/* Top Dark Navy Header Strip (Brand, Open/Close Sidebar Toggle, Session Pill) */}
            <header className="sticky top-0 z-40 h-16 w-full glass-nav px-3 sm:px-5 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        type="button"
                        onClick={toggleSidebar}
                        title={isSidebarOpen ? 'Collapse Left Sidebar' : 'Open Left Sidebar'}
                        aria-label="Toggle Left Navigation Sidebar"
                        className="p-2 rounded-lg text-slate-200 bg-[#162238] hover:bg-[#1e2d4a] border border-[#26354d] transition active:scale-95 flex-shrink-0"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>

                    <div
                        onClick={() => {
                            setOpenDropdown(null);
                            if (user?.role === 'admin') {
                                clearAdminSessionContext();
                            }
                            navigate(getHomePath());
                        }}
                        className="flex items-center gap-2.5 sm:gap-3 cursor-pointer min-w-0"
                    >
                        <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center shadow-xs flex-shrink-0">
                            <LayersIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm sm:text-base font-bold text-slate-100 tracking-tight truncate leading-tight">
                                Project Review Portal
                            </div>
                            <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400 truncate">
                                Academic Portal <span className="hidden md:inline text-blue-400">· V2.4</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Utility Cluster */}
                <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
                    <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162238] border border-[#26354d] text-xs font-semibold text-slate-200">
                        <CalendarIcon className="w-3.5 h-3.5 text-blue-400" />
                        <span className="max-w-[180px] truncate">{sessionName}</span>
                    </div>

                    {isReadOnly && (
                        <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            <LockIcon className="w-3 h-3" />
                            Read-Only
                        </span>
                    )}

                    <button
                        type="button"
                        onClick={handleLogout}
                        title="Sign Out"
                        aria-label="Sign Out"
                        className="p-2 rounded-lg text-slate-300 bg-[#162238] hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/30 border border-[#26354d] transition active:scale-95"
                    >
                        <LogoutIcon className="w-4 h-4" />
                    </button>
                </div>
            </header>

            {/* Desktop Open/Closable & Adjustable Left Sidebar */}
            <aside
                aria-label="Primary Sidebar Navigation"
                className="hidden lg:flex fixed left-0 top-16 bottom-0 z-30 bg-[#0f172a] overflow-hidden shadow-[4px_0_24px_-4px_rgba(2,6,23,0.65)]"
                style={{
                    width: isSidebarOpen ? `${sidebarWidth}px` : '0px',
                    transition: isResizing ? 'none' : 'width 240ms cubic-bezier(0.16, 1, 0.3, 1)',
                    borderRight: isSidebarOpen ? '1px solid #1e2d48' : 'none',
                }}
            >
                {renderSidebarInner()}

                {/* Width Adjustable Drag Handle */}
                {isSidebarOpen && (
                    <div
                        role="separator"
                        aria-orientation="vertical"
                        title="Drag to resize sidebar (double-click to reset width)"
                        onMouseDown={startResizing}
                        onDoubleClick={resetSidebarWidth}
                        className="absolute top-0 right-0 bottom-0 w-2 cursor-col-resize group flex items-center justify-center hover:bg-blue-500/25 transition-colors z-40"
                    >
                        <div className="w-0.5 h-10 rounded-full bg-slate-600/40 group-hover:bg-blue-400 transition-colors" />
                    </div>
                )}
            </aside>

            {/* Mobile Left Slide-Over Drawer */}
            {isMobileOpen && (
                <div className="lg:hidden fixed inset-0 z-50 flex">
                    <div
                        onClick={() => setIsMobileOpen(false)}
                        className="fixed inset-0 bg-[#020617]/75 backdrop-blur-xs transition-opacity"
                    />
                    <div className="relative h-full bg-[#0f172a] shadow-2xl z-10 animate-slide-in flex flex-col max-w-[85vw] border-r border-[#1e2d48]">
                        {renderSidebarInner()}
                    </div>
                </div>
            )}
        </>
    );
};

export default Navbar;
