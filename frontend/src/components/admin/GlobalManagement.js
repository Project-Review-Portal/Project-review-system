import React from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import UserManagement from './UserManagement';
import ProgrammeManagement from './ProgrammeManagement';
import { CalendarIcon } from '../ui/Icons';

const GlobalManagement = () => {
    const { sessionId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const searchParams = new URLSearchParams(location.search);
    const activeSection = searchParams.get('section') || 'faculty';

    const storedSessionId = sessionId || localStorage.getItem('selectedSessionId');
    const storedSessionName = localStorage.getItem('selectedSessionName');

    if (sessionId && localStorage.getItem('selectedSessionId') !== sessionId) {
        localStorage.setItem('selectedSessionId', sessionId);
    }

    const handleBack = () => {
        if (storedSessionId) {
            navigate(`/admin-dashboard/session/${storedSessionId}`);
        } else {
            navigate('/admin-dashboard');
        }
    };

    const isProgrammes = activeSection === 'programmes';

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
            {/* Dark Navy & Blue Header */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                        <button
                            onClick={handleBack}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-blue-300 bg-[#162238] px-3 py-1.5 rounded-lg border border-[#26354d] transition"
                        >
                            <span>← Back to Session Programmes</span>
                        </button>
                        {storedSessionName && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                <CalendarIcon className="w-3.5 h-3.5 text-blue-400" />
                                <span>{storedSessionName}</span>
                            </span>
                        )}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
                        Global Management
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Manage faculty directories, designation supervision limits, and academic programmes for this session.
                    </p>
                </div>
            </div>

            {/* Strictly Selected Sub-Section Only */}
            {!isProgrammes ? (
                <section id="global-faculty" className="au-card overflow-hidden">
                    <div className="px-6 py-4 bg-[#162238] border-b border-[#1e2d48] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-blue-600 text-white font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            01
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-slate-100">Faculty &amp; Designation Limits</h2>
                            <p className="text-xs text-slate-400">Register faculty members and configure supervision quotas per designation.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-[#111b2e]">
                        <UserManagement key={`gm-faculty-${storedSessionId || 'default'}`} globalOnly />
                    </div>
                </section>
            ) : (
                <section id="global-programmes" className="au-card overflow-hidden">
                    <div className="px-6 py-4 bg-[#162238] border-b border-[#1e2d48] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-blue-600 text-white font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            02
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-slate-100">Programs Offered</h2>
                            <p className="text-xs text-slate-400">Create, import, pause, or maintain degree programmes for this term.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-[#111b2e]">
                        <ProgrammeManagement key={`gm-programmes-${storedSessionId || 'default'}`} sessionId={storedSessionId} />
                    </div>
                </section>
            )}
        </div>
    );
};

export default GlobalManagement;
