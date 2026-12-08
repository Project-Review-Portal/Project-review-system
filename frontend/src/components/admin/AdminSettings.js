import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import MaxTeamSizeSettings from './MaxTeamSizeSettings';
import GuideSelectionSettings from './GuideSelectionSettings';
import ReviewsVivaSettings from './ReviewsVivaSettings';
import { ShieldCheckIcon } from '../ui/Icons';

const AdminSettings = ({ programme = 'B.E. CSE' }) => {
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const activeSection = searchParams.get('section');

    useEffect(() => {
        if (!activeSection) return;
        const target = document.getElementById(`admin-settings-${activeSection}`);
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [activeSection]);

    const subSections = [
        {
            id: 'guide-selection',
            step: '01',
            title: 'Guide Selection Request Settings',
            description: 'Configure registration open and closing timestamps for team guide requests.',
            component: <GuideSelectionSettings programme={programme} />,
        },
        {
            id: 'team-size',
            step: '02',
            title: 'Team Size Limits',
            description: 'Establish maximum student membership permitted per project team.',
            component: <MaxTeamSizeSettings programme={programme} />,
        },
        {
            id: 'reviews',
            step: '03',
            title: 'Reviews & Viva Configuration',
            description: 'Define review counts, Review 0 eligibility, and final Viva evaluation gates.',
            component: <ReviewsVivaSettings programme={programme} />,
        },
    ];

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-12">
            {/* Institutional Page Header */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row justify-between md:items-center gap-4">
                <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9e7622] block mb-1">
                        Programme Administration
                    </span>
                    <h1 className="font-institutional text-2xl sm:text-3xl font-bold text-[#0f2336]">
                        Admin Settings
                    </h1>
                    <p className="text-sm text-[#5b6878] mt-1">
                        Programme-specific academic configurations arranged sequentially from top to bottom.
                    </p>
                </div>
                {programme && (
                    <div className="inline-flex items-center gap-2 bg-[#fdf8ea] border border-[#e7ce93] px-4 py-2 rounded-lg text-[#8a6116] font-semibold text-xs sm:text-sm self-start md:self-auto">
                        <ShieldCheckIcon className="w-4 h-4 text-[#9e7622]" />
                        <span>Active Programme: <strong className="text-[#0f2336]">{programme}</strong></span>
                    </div>
                )}
            </div>

            {/* Vertical Top-to-Down Sub-Sections */}
            <div className="space-y-6">
                {subSections.map((sec) => {
                    const isHighlighted = activeSection === sec.id;
                    return (
                        <section
                            key={sec.id}
                            id={`admin-settings-${sec.id}`}
                            className={`au-card overflow-hidden transition-all scroll-mt-20 ${
                                isHighlighted ? 'border-l-4 border-l-[#c8a24b] ring-1 ring-[#c8a24b]/30' : ''
                            }`}
                        >
                            <div className="px-6 py-4 bg-[#faf8f3] border-b border-[#e5dfd3] flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3">
                                    <span className="w-7 h-7 rounded-md bg-[#0f2336] text-[#f0cf7b] font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                                        {sec.step}
                                    </span>
                                    <div>
                                        <h2 className="text-base font-bold text-[#0f2336] tracking-tight">
                                            {sec.title}
                                        </h2>
                                        <p className="text-xs text-[#5b6878]">{sec.description}</p>
                                    </div>
                                </div>
                            </div>
                            <div className="p-6 bg-white">
                                {sec.component}
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
};

export default AdminSettings;
