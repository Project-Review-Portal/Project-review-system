import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SpotlightCard from './ui/SpotlightCard';
import StatusBadge from './ui/StatusBadge';
import { 
  UsersIcon, 
  CalendarIcon, 
  ClockIcon, 
  CheckCircleIcon, 
  ArrowRightIcon, 
  ShieldCheckIcon,
  SparklesIcon,
  LayersIcon
} from './ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const GuideDashboardHome = () => {
    const [teamFormationOpen, setTeamFormationOpen] = useState(true);
    const [guideSelectionStart, setGuideSelectionStart] = useState(null);
    const [guideSelectionEnd, setGuideSelectionEnd] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchData = async () => {
            try {
                const token = localStorage.getItem('token');
                const configRes = await fetch(`${SERVER_API_KEY}/api/teams/config/public`);
                const configData = await configRes.json();
                setTeamFormationOpen(configData.teamFormationOpen);
                if (token) {
                    const guideDatesRes = await fetch(`${SERVER_API_KEY}/api/guide/selection-dates`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    if (guideDatesRes.ok) {
                        const guideDates = await guideDatesRes.json();
                        setGuideSelectionStart(guideDates.startDate);
                        setGuideSelectionEnd(guideDates.endDate);
                    }
                }
            } catch (err) {
                setError('Could not load session parameters.');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const quickActions = [
        {
            title: 'Manage Requests',
            description: 'Accept or decline student team guide supervision requests.',
            path: '/guide-dashboard/requests',
            icon: UsersIcon,
            tag: 'Action Required'
        },
        {
            title: 'My Supervised Teams',
            description: 'View members, allocated review panels, and project details.',
            path: '/guide-dashboard/my-teams',
            icon: LayersIcon,
            tag: 'Active Groups'
        },
        {
            title: 'Team Attendance',
            description: 'Log and track total project hours against coordinator benchmarks.',
            path: '/guide-dashboard/attendance',
            icon: ClockIcon,
            tag: 'Dynamic Hours'
        },
        {
            title: 'Review Schedules',
            description: 'Check dates, timeslots, and rubrics for upcoming evaluations.',
            path: '/guide-dashboard/review-schedules',
            icon: CalendarIcon,
            tag: 'Timeline'
        }
    ];

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-16">
            {/* Header Hero */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="font-institutional text-2xl sm:text-3xl font-bold text-[#0f2336] tracking-tight">
                            Guide Cockpit
                        </h1>
                        <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-[#fdf8ea] text-[#8a6116] border border-[#e7ce93]">
                            <SparklesIcon className="w-3.5 h-3.5 text-[#9e7622]" />
                            <span>Faculty Guide</span>
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#5b6878] max-w-2xl">
                        Oversee your assigned student project teams, verify weekly attendance hours, and prepare for upcoming review viva sessions.
                    </p>
                </div>
            </div>

            {/* Status & Windows Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SpotlightCard className="p-6 bg-white">
                    <div className="flex items-center justify-between pb-3 border-b border-[#e5dfd3]">
                        <div className="flex items-center gap-2">
                            <ShieldCheckIcon className="w-4 h-4 text-[#9e7622]" />
                            <span className="text-xs font-bold text-[#0f2336] uppercase tracking-wider">Team Formation Window</span>
                        </div>
                        <StatusBadge 
                            type={teamFormationOpen ? 'success' : 'neutral'} 
                            label={teamFormationOpen ? 'Active' : 'Closed'}
                            dot={teamFormationOpen}
                        />
                    </div>
                    <p className="text-xs text-[#5b6878] mt-3 leading-relaxed">
                        {teamFormationOpen
                            ? 'Students can currently form groups, invite team members, and send guide supervision requests.'
                            : 'Team formation has been closed by administration. Only approved teams can proceed.'}
                    </p>
                </SpotlightCard>

                <SpotlightCard className="p-6 bg-white">
                    <div className="flex items-center justify-between pb-3 border-b border-[#e5dfd3]">
                        <div className="flex items-center gap-2">
                            <CalendarIcon className="w-4 h-4 text-[#9e7622]" />
                            <span className="text-xs font-bold text-[#0f2336] uppercase tracking-wider">Guide Selection Window</span>
                        </div>
                        <StatusBadge 
                            type={guideSelectionStart ? 'info' : 'neutral'} 
                            label={guideSelectionStart ? 'Scheduled' : 'Pending Dates'}
                            dot={!!guideSelectionStart}
                        />
                    </div>
                    <div className="mt-3 text-xs text-[#5b6878] font-medium">
                        {guideSelectionStart ? (
                            <div className="space-y-1">
                                <div>Starts: <strong className="text-[#0f2336] font-mono font-semibold">{new Date(guideSelectionStart).toLocaleString()}</strong></div>
                                {guideSelectionEnd && (
                                    <div>Ends: <strong className="text-[#0f2336] font-mono font-semibold">{new Date(guideSelectionEnd).toLocaleString()}</strong></div>
                                )}
                            </div>
                        ) : (
                            <span className="text-[#5b6878]">Selection timeline has not yet been designated by the coordinator.</span>
                        )}
                    </div>
                </SpotlightCard>
            </div>

            {/* Quick Action Hub */}
            <div>
                <h2 className="text-xs font-bold text-[#9e7622] uppercase tracking-[0.14em] mb-4 px-1">
                    Quick Workflows
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {quickActions.map(action => {
                        const Icon = action.icon;
                        return (
                            <SpotlightCard 
                                key={action.title}
                                onClick={() => navigate(action.path)}
                                className="p-5 bg-white cursor-pointer flex flex-col justify-between hover:border-[#c8a24b] transition group"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="w-9 h-9 rounded-lg bg-[#faf8f3] border border-[#e5dfd3] flex items-center justify-center text-[#0f2336] group-hover:bg-[#0f2336] group-hover:text-[#f0cf7b] transition-colors">
                                            <Icon className="w-4 h-4" />
                                        </div>
                                        <span className="text-[10px] font-bold text-[#8a6116] bg-[#fdf8ea] border border-[#e7ce93] px-2 py-0.5 rounded-full">
                                            {action.tag}
                                        </span>
                                    </div>
                                    <h3 className="text-sm font-bold text-[#0f2336] group-hover:text-[#9e7622] transition-colors">
                                        {action.title}
                                    </h3>
                                    <p className="text-xs text-[#5b6878] mt-1 line-clamp-2">
                                        {action.description}
                                    </p>
                                </div>

                                <div className="mt-4 pt-3 border-t border-[#e5dfd3] flex items-center justify-between text-xs font-bold text-[#0f2336]">
                                    <span>Access</span>
                                    <ArrowRightIcon className="w-3.5 h-3.5 text-[#9e7622] group-hover:translate-x-1 transition-transform" />
                                </div>
                            </SpotlightCard>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default GuideDashboardHome;
