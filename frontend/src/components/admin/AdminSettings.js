import React from 'react';
import { useLocation } from 'react-router-dom';
import MaxTeamSizeSettings from './MaxTeamSizeSettings';
import GuideSelectionSettings from './GuideSelectionSettings';
import ReviewsVivaSettings from './ReviewsVivaSettings';
import { ShieldCheckIcon } from '../ui/Icons';

const AdminSettings = ({ programme = 'B.E. CSE' }) => {
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const activeSection = searchParams.get('section') || 'guide-selection';

    const sectionsMap = {
        'guide-selection': {
            step: '01',
            title: 'Guide Selection Request Settings',
            description: 'Configure registration open and closing timestamps for team guide requests.',
            component: <GuideSelectionSettings programme={programme} />,
        },
        'team-size': {
            step: '02',
            title: 'Team Size Limits',
            description: 'Establish maximum student membership permitted per project team.',
            component: <MaxTeamSizeSettings programme={programme} />,
        },
        'reviews': {
            step: '03',
            title: 'Reviews & Viva Configuration',
            description: 'Define review counts, Review 0 eligibility, and final Viva evaluation gates.',
            component: <ReviewsVivaSettings programme={programme} />,
        },
    };

    const currentSection = sectionsMap[activeSection] || sectionsMap['guide-selection'];

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-12">
            {/* Dark Navy & Blue Page Header */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row justify-between md:items-center gap-4">
                <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-400 block mb-1">
                        Programme Administration
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
                        Admin Settings
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Configure academic parameters for this programme using the navigation sections on the left.
                    </p>
                </div>
                {programme && (
                    <div className="inline-flex items-center gap-2 bg-blue-500/15 border border-blue-500/35 px-4 py-2 rounded-lg text-blue-300 font-semibold text-xs sm:text-sm self-start md:self-auto">
                        <ShieldCheckIcon className="w-4 h-4 text-blue-400" />
                        <span>Active Programme: <strong className="text-white">{programme}</strong></span>
                    </div>
                )}
            </div>

            {/* Selected Sub-Section Only */}
            <section
                id={`admin-settings-${activeSection}`}
                className="au-card overflow-hidden"
            >
                <div className="px-6 py-4 bg-[#162238] border-b border-[#1e2d48] flex items-center gap-3">
                    <span className="w-7 h-7 rounded-md bg-blue-600 text-white font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {currentSection.step}
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-100 tracking-tight">
                            {currentSection.title}
                        </h2>
                        <p className="text-xs text-slate-400">{currentSection.description}</p>
                    </div>
                </div>
                <div className="p-6 bg-[#111b2e]">
                    {currentSection.component}
                </div>
            </section>
        </div>
    );
};

export default AdminSettings;
