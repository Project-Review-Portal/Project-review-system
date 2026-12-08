import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import MaterialSettings from './MaterialSettings';
import MaterialUploads from './MaterialUploads';

const MaterialsTab = () => {
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const activeSection = searchParams.get('section');

    useEffect(() => {
        if (!activeSection) return;
        const target = document.getElementById(`materials-${activeSection}`);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [activeSection]);

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
            {/* Institutional Header */}
            <div className="au-card-accent p-6 sm:p-8">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9e7622] block mb-1">
                    Coordinator Deliverables
                </span>
                <h1 className="font-institutional text-2xl sm:text-3xl font-bold text-[#0f2336]">
                    Student Project Uploads &amp; Materials
                </h1>
                <p className="text-sm text-[#5b6878] mt-1">
                    Configure deliverable submission windows and review student team uploads top to bottom.
                </p>
            </div>

            {/* Vertical Top-to-Down Sub-Sections */}
            <div className="space-y-6">
                <section
                    id="materials-settings"
                    className={`au-card overflow-hidden scroll-mt-20 ${
                        activeSection === 'settings' ? 'border-l-4 border-l-[#c8a24b] ring-1 ring-[#c8a24b]/30' : ''
                    }`}
                >
                    <div className="px-6 py-4 bg-[#faf8f3] border-b border-[#e5dfd3] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-[#0f2336] text-[#f0cf7b] font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            01
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-[#0f2336]">Submission Settings &amp; Requirements</h2>
                            <p className="text-xs text-[#5b6878]">Define required deliverable types, deadlines, and format rules.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-white">
                        <MaterialSettings />
                    </div>
                </section>

                <section
                    id="materials-uploads"
                    className={`au-card overflow-hidden scroll-mt-20 ${
                        activeSection === 'uploads' ? 'border-l-4 border-l-[#c8a24b] ring-1 ring-[#c8a24b]/30' : ''
                    }`}
                >
                    <div className="px-6 py-4 bg-[#faf8f3] border-b border-[#e5dfd3] flex items-center gap-3">
                        <span className="w-7 h-7 rounded-md bg-[#0f2336] text-[#f0cf7b] font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            02
                        </span>
                        <div>
                            <h2 className="text-base font-bold text-[#0f2336]">Team Uploads &amp; Repository</h2>
                            <p className="text-xs text-[#5b6878]">Inspect, verify, and download submitted project reports and presentations.</p>
                        </div>
                    </div>
                    <div className="p-4 sm:p-6 bg-white">
                        <MaterialUploads />
                    </div>
                </section>
            </div>
        </div>
    );
};

export default MaterialsTab;
