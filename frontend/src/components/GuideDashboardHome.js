import React, { useState, useEffect } from 'react';
import SpotlightCard from './ui/SpotlightCard';
import StatusBadge from './ui/StatusBadge';
import { 
  CalendarIcon, 
  ShieldCheckIcon,
  SparklesIcon
} from './ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const GuideDashboardHome = () => {
    const [teamFormationOpen, setTeamFormationOpen] = useState(true);
    const [guideSelectionStart, setGuideSelectionStart] = useState(null);
    const [guideSelectionEnd, setGuideSelectionEnd] = useState(null);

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
                console.error('Could not load session parameters:', err);
            }
        };
        fetchData();
    }, []);

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-16">
            {/* Header Hero */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                            Guide Dashboard
                        </h1>
                        <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            <SparklesIcon className="w-3.5 h-3.5 text-blue-400" />
                            <span>Faculty Guide</span>
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
                        Oversee your assigned student project teams, verify weekly attendance hours, and prepare for upcoming review viva sessions.
                    </p>
                </div>
            </div>

            {/* Status & Windows Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SpotlightCard className="p-6">
                    <div className="flex items-center justify-between pb-3 border-b border-[#1e2d48]">
                        <div className="flex items-center gap-2">
                            <ShieldCheckIcon className="w-4 h-4 text-blue-400" />
                            <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Team Formation Window</span>
                        </div>
                        <StatusBadge 
                            type={teamFormationOpen ? 'success' : 'neutral'} 
                            label={teamFormationOpen ? 'Active' : 'Closed'}
                        />
                    </div>
                    <p className="text-xs text-slate-400 mt-3 leading-relaxed">
                        {teamFormationOpen
                            ? 'Students can currently form groups, invite team members, and send guide supervision requests.'
                            : 'Team formation has been closed by administration. Only approved teams can proceed.'}
                    </p>
                </SpotlightCard>

                <SpotlightCard className="p-6">
                    <div className="flex items-center justify-between pb-3 border-b border-[#1e2d48]">
                        <div className="flex items-center gap-2">
                            <CalendarIcon className="w-4 h-4 text-blue-400" />
                            <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Guide Selection Window</span>
                        </div>
                        <StatusBadge 
                            type={guideSelectionStart ? 'info' : 'neutral'} 
                            label={guideSelectionStart ? 'Scheduled' : 'Pending Dates'}
                        />
                    </div>
                    <div className="mt-3 text-xs text-slate-400 font-medium">
                        {guideSelectionStart ? (
                            <div className="space-y-1">
                                <div>Starts: <strong className="text-slate-100 font-mono font-semibold">{new Date(guideSelectionStart).toLocaleString()}</strong></div>
                                {guideSelectionEnd && (
                                    <div>Ends: <strong className="text-slate-100 font-mono font-semibold">{new Date(guideSelectionEnd).toLocaleString()}</strong></div>
                                )}
                            </div>
                        ) : (
                            <span className="text-slate-400">Selection timeline has not yet been designated by the coordinator.</span>
                        )}
                    </div>
                </SpotlightCard>
            </div>
        </div>
    );
};

export default GuideDashboardHome;
