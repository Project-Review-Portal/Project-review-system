import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ADMIN_WORKFLOW_STEPS, getHelpForLocation } from './adminHelpContent';

const FaqItem = ({ item, isOpen, onToggle }) => (
    <div className="rounded-xl bg-[#162238]/80 border border-[#243554] overflow-hidden transition">
        <button
            type="button"
            onClick={onToggle}
            className="w-full px-3.5 py-3 text-left flex items-start justify-between gap-2 hover:bg-[#1b2944]/70 transition"
        >
            <span className="text-xs font-bold text-slate-100 leading-snug">
                {item.q}
            </span>
            <svg
                className={`w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5 transition-transform duration-150 ${
                    isOpen ? 'rotate-180 text-blue-400' : ''
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
            >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
        </button>
        {isOpen && (
            <div className="px-3.5 pb-3.5 pt-1 border-t border-[#1e2d48] space-y-2">
                <p className="text-[11px] text-slate-300 leading-relaxed">
                    {item.a}
                </p>
                {item.example && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-[#0b1120]/80 border border-blue-500/25 text-[11px] text-blue-300 font-medium leading-relaxed">
                        {item.example}
                    </div>
                )}
            </div>
        )}
    </div>
);

const AdminHelpOverlay = ({ user }) => {
    const location = useLocation();
    const [isOpen, setIsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState('page'); // 'page' | 'workflow'
    const [openIndices, setOpenIndices] = useState(new Set([0]));

    const pageHelp = getHelpForLocation(location.pathname, location.search);

    // Reset expanded FAQ to first item when switching pages
    useEffect(() => {
        setOpenIndices(new Set([0]));
    }, [location.pathname, location.search, activeTab]);

    useEffect(() => {
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                setIsOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen]);

    // Strictly admin-only
    if (!user || user.role !== 'admin') {
        return null;
    }

    const activeItems = activeTab === 'page' ? pageHelp.faqs : ADMIN_WORKFLOW_STEPS;
    const allExpanded = activeItems.length > 0 && openIndices.size === activeItems.length;

    const toggleIndex = (idx) => {
        setOpenIndices((prev) => {
            const next = new Set(prev);
            if (next.has(idx)) {
                next.delete(idx);
            } else {
                next.add(idx);
            }
            return next;
        });
    };

    const toggleAll = () => {
        if (allExpanded) {
            setOpenIndices(new Set());
        } else {
            setOpenIndices(new Set(activeItems.map((_, idx) => idx)));
        }
    };

    return (
        <>
            {/* Floating Admin-Only Help Button */}
            <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                title="Admin Help & FAQs"
                className={`fixed bottom-6 right-6 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold shadow-xl border transition-all active:scale-95 ${
                    isOpen
                        ? 'bg-amber-500 text-slate-950 border-amber-300 hover:bg-amber-400'
                        : 'bg-blue-600 text-white border-blue-400/50 hover:bg-blue-500'
                }`}
            >
                <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[11px] font-extrabold">
                    ?
                </span>
                <span>{isOpen ? 'Close Help' : 'Help'}</span>
            </button>

            {/* Slide-Over Admin Help Sidebar */}
            {isOpen && (
                <aside className="fixed top-16 right-0 bottom-0 w-full max-w-sm z-40 bg-[#0f172a]/95 border-l border-[#1e2d48] shadow-2xl backdrop-blur-xl flex flex-col">
                    <div className="p-4 border-b border-[#1e2d48] flex items-center justify-between bg-[#162238]">
                        <div>
                            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400 block">
                                Admin Help
                            </span>
                            <h3 className="text-base font-bold text-slate-100">{pageHelp.pageTitle}</h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center font-bold"
                        >
                            ×
                        </button>
                    </div>

                    {/* Tabs & Expand/Collapse All */}
                    <div className="px-4 pt-3 pb-2.5 border-b border-[#1e2d48] flex items-center justify-between gap-2">
                        <div className="flex gap-1.5">
                            <button
                                type="button"
                                onClick={() => setActiveTab('page')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                    activeTab === 'page'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-[#162238] text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                Page FAQs
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab('workflow')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                    activeTab === 'workflow'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-[#162238] text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                Setup Guide
                            </button>
                        </div>

                        {activeItems.length > 0 && (
                            <button
                                type="button"
                                onClick={toggleAll}
                                className="text-[11px] font-semibold text-blue-400 hover:text-blue-300"
                            >
                                {allExpanded ? 'Collapse All' : 'Expand All'}
                            </button>
                        )}
                    </div>

                    {/* FAQ List */}
                    <div className="flex-1 overflow-y-auto p-4 pb-20 space-y-2.5">
                        <p className="text-xs text-slate-400 leading-relaxed mb-1">
                            {activeTab === 'page'
                                ? pageHelp.pageSummary
                                : 'Recommended order to set up a new academic session:'}
                        </p>

                        {activeItems.length === 0 ? (
                            <div className="p-4 rounded-xl border border-dashed border-[#243554] text-xs text-slate-400 text-center">
                                Switch to <strong>Setup Guide</strong> for the full Admin walkthrough.
                            </div>
                        ) : (
                            activeItems.map((item, idx) => (
                                <FaqItem
                                    key={`${activeTab}-${idx}`}
                                    item={item}
                                    isOpen={openIndices.has(idx)}
                                    onToggle={() => toggleIndex(idx)}
                                />
                            ))
                        )}
                    </div>
                </aside>
            )}
        </>
    );
};

export default AdminHelpOverlay;
