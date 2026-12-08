import React from 'react';
import { useLocation } from 'react-router-dom';
import MaterialSettings from './MaterialSettings';
import MaterialUploads from './MaterialUploads';

const MaterialsTab = () => {
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const activeSection = searchParams.get('section') || 'settings';
    const isUploads = activeSection === 'uploads';

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
            {/* Dark Navy & Blue Header */}
            <div className="au-card-accent p-6 sm:p-8">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-400 block mb-1">
                    Coordinator Deliverables
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
                    Student Project Uploads &amp; Materials
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                    Configure deliverable submission windows or review student team uploads using the sidebar links.
                </p>
            </div>

            {/* Strictly Selected Sub-Section Only */}
            {!isUploads ? (
                <section id="materials-settings" className="au-card overflow-hidden">
                    <div className="px-6 py-4 bg-[#162238] border-b border-[#1e2d48] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-blue-600 text-white font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            01
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-slate-100">Submission Settings &amp; Requirements</h2>
                            <p className="text-xs text-slate-400">Define required deliverable types, deadlines, and format rules.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-[#111b2e]">
                        <MaterialSettings />
                    </div>
                </section>
            ) : (
                <section id="materials-uploads" className="au-card overflow-hidden">
                    <div className="px-6 py-4 bg-[#162238] border-b border-[#1e2d48] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-blue-600 text-white font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            02
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-slate-100">Team Uploads &amp; Repository</h2>
                            <p className="text-xs text-slate-400">Inspect, verify, and download submitted project reports and presentations.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-[#111b2e]">
                        <MaterialUploads />
                    </div>
                </section>
            )}
        </div>
    );
};

export default MaterialsTab;
