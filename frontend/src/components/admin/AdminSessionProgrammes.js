import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import { LayersIcon, LockIcon, ArrowRightIcon, ShieldCheckIcon } from '../ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const AdminSessionProgrammes = () => {
    const { sessionId } = useParams();
    const navigate = useNavigate();
    const [session, setSession] = useState(null);
    const [programmes, setProgrammes] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (sessionId) {
            localStorage.setItem('selectedSessionId', sessionId);
        }
        fetchSessionAndProgrammes();
    }, [sessionId]);

    const fetchSessionAndProgrammes = async () => {
        try {
            const token = localStorage.getItem('token');
            const headers = {
                Authorization: `Bearer ${token}`,
                'X-Selected-Session': sessionId
            };

            const sessionRes = await axios.get(`${SERVER_API_KEY}/api/sessions`, { headers });
            const allSessions = sessionRes.data.sessions || [];
            const currentSession = allSessions.find(s => s._id === sessionId);
            setSession(currentSession);
            if (currentSession) {
                localStorage.setItem('selectedSessionName', currentSession.name);
            }

            const progRes = await axios.get(`${SERVER_API_KEY}/api/programmes?sessionId=${sessionId}`, { headers });
            setProgrammes(progRes.data || []);
        } catch (err) {
            console.error('Error fetching session programmes:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectProgramme = (progName) => {
        const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
        storedUser.programme = progName;
        storedUser.session = sessionId;
        localStorage.setItem('user', JSON.stringify(storedUser));
        localStorage.setItem('selectedSessionId', sessionId);
        if (session) {
            localStorage.setItem('selectedSessionName', session.name);
        }
        navigate(`/admin-dashboard/programme/${encodeURIComponent(progName)}`);
    };

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-12">
            {/* Institutional Session Header */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2.5 flex-wrap mb-2">
                        <button
                            onClick={() => navigate('/admin-dashboard')}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f2336] hover:text-[#9e7622] bg-[#faf8f3] px-3 py-1.5 rounded-lg border border-[#dcd5c6] transition"
                        >
                            <span>← Back to Sessions</span>
                        </button>
                        {session?.isCurrent && (
                            <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-[#fdf8ea] text-[#8a6116] border border-[#e7ce93]">
                                Current Term
                            </span>
                        )}
                        {session?.isAdvanced && (
                            <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-[#0f2336] text-[#f0cf7b]">
                                Advanced
                            </span>
                        )}
                        {session?.isReadOnly && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-[#f3f1eb] text-[#5b6878] border border-[#dcd5c6]">
                                <LockIcon className="w-3 h-3" />
                                Read-Only
                            </span>
                        )}
                    </div>
                    <h1 className="font-institutional text-2xl sm:text-3xl font-bold text-[#0f2336]">
                        {session ? session.name : 'Session Programmes'}
                    </h1>
                    <p className="text-sm text-[#5b6878] mt-1">
                        Select an academic programme below or access Global Management directly from the left navigation sidebar.
                    </p>
                </div>
            </div>

            {/* Programmes Grid / List */}
            <div className="au-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[#e5dfd3] pb-3">
                    <div>
                        <h2 className="text-sm font-bold uppercase tracking-wider text-[#0f2336]">
                            Available Programmes
                        </h2>
                        <p className="text-xs text-[#5b6878]">Manage student registrations, review panels, marks, and attendance per programme.</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-[#faf8f3] border border-[#e5dfd3] font-mono text-xs font-semibold text-[#0f2336] tabular-nums">
                        {programmes.length} Total
                    </span>
                </div>

                {loading ? (
                    <div className="text-[#5b6878] text-sm animate-pulse py-6">Loading programmes...</div>
                ) : programmes.length === 0 ? (
                    <div className="p-10 text-center bg-[#faf8f3] border border-dashed border-[#d7d0c3] rounded-xl text-[#5b6878]">
                        <div className="w-12 h-12 rounded-full bg-[#0f2336] text-[#f0cf7b] flex items-center justify-center mx-auto mb-3">
                            <LayersIcon className="w-5 h-5" />
                        </div>
                        <div className="font-bold text-[#0f2336] mb-1">No programmes added yet</div>
                        <p className="text-xs text-[#5b6878] mb-4">Add programmes (e.g. B.E. CSE, M.E. Big Data) via Global Management in the left sidebar.</p>
                        <button
                            onClick={() => navigate(`/admin-dashboard/session/${sessionId}/global-management?section=programmes`)}
                            className="bg-[#0f2336] text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#18334d] transition"
                        >
                            Open Programs Offered
                        </button>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {programmes.map(pg => {
                            const isUG = pg.name && pg.name.trim().toLowerCase().includes('b.e');
                            const isPaused = pg.status === 'paused';

                            return (
                                <button
                                    key={pg._id}
                                    onClick={() => handleSelectProgramme(pg.name)}
                                    className="group w-full flex items-center justify-between p-4 rounded-xl bg-white border border-[#e5dfd3] hover:border-[#c8a24b] hover:shadow-sm text-left transition-all"
                                >
                                    <div className="flex items-center gap-3.5 min-w-0">
                                        <div className="w-10 h-10 rounded-lg bg-[#faf8f3] border border-[#e5dfd3] text-[#0f2336] flex items-center justify-center flex-shrink-0 group-hover:bg-[#0f2336] group-hover:text-[#f0cf7b] transition-colors">
                                            <ShieldCheckIcon className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <span className="text-base font-bold text-[#0f2336]">{pg.name}</span>
                                                <span className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${
                                                    isPaused
                                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                }`}>
                                                    {isPaused ? 'Paused' : 'Active'}
                                                </span>
                                            </div>
                                            <div className="text-xs text-[#5b6878] mt-0.5">
                                                {isUG ? 'Undergraduate Programme' : 'Postgraduate Programme'}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f2336] bg-[#faf8f3] px-3 py-1.5 rounded-lg border border-[#dcd5c6] group-hover:bg-[#0f2336] group-hover:text-[#f0cf7b] transition">
                                        <span>Manage</span>
                                        <ArrowRightIcon className="w-3.5 h-3.5" />
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminSessionProgrammes;
