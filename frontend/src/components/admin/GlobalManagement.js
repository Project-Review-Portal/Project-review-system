import React, { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import UserManagement from './UserManagement';
import ProgrammeManagement from './ProgrammeManagement';
import { CalendarIcon } from '../ui/Icons';

const GlobalManagement = () => {
    const { sessionId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const searchParams = new URLSearchParams(location.search);
    const activeSection = searchParams.get('section');

    const storedSessionId = sessionId || localStorage.getItem('selectedSessionId');
    const storedSessionName = localStorage.getItem('selectedSessionName');

    useEffect(() => {
        if (!activeSection) return;
        const target = document.getElementById(`global-${activeSection}`);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [activeSection]);

    const handleBack = () => {
        if (storedSessionId) {
            navigate(`/admin-dashboard/session/${storedSessionId}`);
        } else {
            navigate('/admin-dashboard');
        }
    };

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
            {/* Institutional Header */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <button
                            onClick={handleBack}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f2336] hover:text-[#9e7622] bg-[#faf8f3] px-3 py-1.5 rounded-lg border border-[#dfd8c8] transition"
                        >
                            <span>← Back to Session Programmes</span>
                        </button>
                        {storedSessionName && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full bg-[#fdf8ea] text-[#8a6116] border border-[#e7ce93]">
                                <CalendarIcon className="w-3.5 h-3.5 text-[#9e7622]" />
                                <span>{storedSessionName}</span>
                            </span>
                        )}
                    </div>
                    <h1 className="font-institutional text-2xl sm:text-3xl font-bold text-[#0f2336]">
                        Global Management
                    </h1>
                    <p className="text-sm text-[#5b6878] mt-1">
                        Manage faculty directories, designation supervision limits, and academic programmes for this session.
                    </p>
                </div>
            </div>

            {/* Vertical Top-to-Down Sub-Sections */}
            <div className="space-y-6">
                <section
                    id="global-faculty"
                    className={`au-card overflow-hidden scroll-mt-20 ${
                        activeSection === 'faculty' ? 'border-l-4 border-l-[#c8a24b] ring-1 ring-[#c8a24b]/30' : ''
                    }`}
                >
                    <div className="px-6 py-4 bg-[#faf8f3] border-b border-[#e5dfd3] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-[#0f2336] text-[#f0cf7b] font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            01
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-[#0f2336]">Faculty &amp; Designation Limits</h2>
                            <p className="text-xs text-[#5b6878]">Register faculty members and configure supervision quotas per designation.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-white">
                        <UserManagement globalOnly />
                    </div>
                </section>

                <section
                    id="global-programmes"
                    className={`au-card overflow-hidden scroll-mt-20 ${
                        activeSection === 'programmes' ? 'border-l-4 border-l-[#c8a24b] ring-1 ring-[#c8a24b]/30' : ''
                    }`}
                >
                    <div className="px-6 py-4 bg-[#faf8f3] border-b border-[#e5dfd3] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-[#0f2336] text-[#f0cf7b] font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            02
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-[#0f2336]">Programs Offered</h2>
                            <p className="text-xs text-[#5b6878]">Create, import, pause, or maintain degree programmes for this term.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-white">
                        <ProgrammeManagement />
                    </div>
                </section>
            </div>
        </div>
    );
};

export default GlobalManagement;
