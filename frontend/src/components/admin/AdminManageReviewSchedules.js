import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const normalizeProgramme = (val) => {
    const clean = String(val || '').trim().toLowerCase();
    if (clean === 'ug' || clean === 'b.e computer science and engineering' || clean === 'b.e. cse') {
        return 'b.e. cse';
    }
    return clean;
};

const formatPeriodLabel = (startStr, endStr) => {
    if (!startStr) return 'N/A';
    const s = new Date(startStr);
    const e = endStr ? new Date(endStr) : null;
    const pad = (n) => String(n).padStart(2, '0');

    const formatTime = (dateObj) => {
        let hours = dateObj.getHours();
        const minutes = pad(dateObj.getMinutes());
        const ampm = hours >= 12 ? 'pm' : 'am';
        hours = hours % 12;
        hours = hours ? hours : 12;
        return `${pad(hours)}.${minutes} ${ampm}`;
    };

    return e ? `${formatTime(s)} to ${formatTime(e)}` : formatTime(s);
};

const AdminManageReviewSchedules = ({ programme }) => {
    const [panels, setPanels] = useState([]);
    const [selectedPanel, setSelectedPanel] = useState(null);
    const [panelSlots, setPanelSlots] = useState([]);
    const [slotTypes, setSlotTypes] = useState(['review0', 'review1', 'review2', 'review3', 'viva']);
    const [selectedSlotType, setSelectedSlotType] = useState('review0');
    const [loadingPanels, setLoadingPanels] = useState(true);
    const [loadingSlots, setLoadingSlots] = useState(false);

    const getEffectiveProgramme = useCallback(() => {
        if (programme) return programme;
        try {
            const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
            return storedUser.programme || '';
        } catch (e) {
            return '';
        }
    }, [programme]);

    const fetchInitialPanels = useCallback(async () => {
        setLoadingPanels(true);
        setSelectedPanel(null);
        setPanelSlots([]);
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };
            const effectiveProg = getEffectiveProgramme();
            const progParam = effectiveProg ? `?programme=${encodeURIComponent(effectiveProg)}` : '';

            const [panelsRes, settingsRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/admin/panels-with-members${progParam}`, { headers }),
                axios.get(`${SERVER_API_KEY}/api/auth/review-settings`, { headers }).catch(() => ({ data: {} }))
            ]);

            let fetchedPanels = (panelsRes.data || []).filter(
                p => String(p.panelType || 'review').toLowerCase() !== 'viva'
            );
            if (effectiveProg) {
                const targetProg = normalizeProgramme(effectiveProg);
                fetchedPanels = fetchedPanels.filter(p => normalizeProgramme(p.programme) === targetProg);
            }
            setPanels(fetchedPanels);

            const validSlots = settingsRes.data?.validSlotTypes || ['review0', 'review1', 'review2', 'review3', 'viva'];
            setSlotTypes(validSlots);
            if (validSlots.length > 0) {
                setSelectedSlotType(validSlots[0]);
            }
        } catch (err) {
            console.error('Error fetching panels:', err);
            toast.error(err.response?.data?.message || 'Failed to load panels.');
        } finally {
            setLoadingPanels(false);
        }
    }, [getEffectiveProgramme]);

    useEffect(() => {
        fetchInitialPanels();
    }, [fetchInitialPanels]);

    const handleSelectPanel = async (panel) => {
        setSelectedPanel(panel);
        setLoadingSlots(true);
        setPanelSlots([]);
        if (panel.panelType === 'viva' && slotTypes.includes('viva')) {
            setSelectedSlotType('viva');
        } else if (slotTypes.length > 0) {
            setSelectedSlotType(slotTypes[0]);
        }

        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };
            const effectiveProg = getEffectiveProgramme();
            const params = new URLSearchParams();
            if (effectiveProg) params.set('programme', effectiveProg);
            params.set('panelId', panel._id);

            const res = await axios.get(`${SERVER_API_KEY}/api/admin/review-schedules?${params.toString()}`, { headers });
            setPanelSlots(res.data || []);
        } catch (err) {
            console.error('Error fetching panel schedules:', err);
            toast.error(err.response?.data?.message || 'Failed to fetch panel review schedules.');
        } finally {
            setLoadingSlots(false);
        }
    };

    // Filter slots by selected stage (review0, review1, review2, review3, viva)
    const filteredSlots = panelSlots.filter(s => {
        const sType = (s.slotType || s.type || '').toString().toLowerCase();
        return sType === selectedSlotType;
    });

    // Group slots chronologically by date
    const dateGroupsMap = new Map();
    filteredSlots.forEach(s => {
        const rawDate = s.date || s.startTime;
        if (!rawDate) return;
        const d = new Date(rawDate);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        if (!dateGroupsMap.has(dateKey)) {
            dateGroupsMap.set(dateKey, {
                dateKey,
                dateVal: d,
                slots: []
            });
        }
        dateGroupsMap.get(dateKey).slots.push(s);
    });
    const sortedDates = Array.from(dateGroupsMap.values()).sort((a, b) => a.dateVal - b.dateVal);

    if (loadingPanels) {
        return <div className="text-center p-8 font-bold text-gray-600">Loading Panels...</div>;
    }

    return (
        <div className="bg-white p-6 rounded-lg shadow-md max-w-7xl mx-auto">
            {!selectedPanel ? (
                <div className="space-y-4">
                    <h2 className="text-2xl font-bold mb-6 text-gray-800">All Panels</h2>
                    {panels.length === 0 ? (
                        <div className="p-6 bg-gray-50 border rounded-lg text-center text-gray-500 font-semibold">
                            No panels found for this programme in the selected session.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4">
                            {panels.map(panel => (
                                <div
                                    key={panel._id}
                                    onClick={() => handleSelectPanel(panel)}
                                    className="border-2 border-indigo-100 hover:border-indigo-500 bg-indigo-50/10 hover:bg-indigo-50/20 p-5 rounded-lg cursor-pointer transition-all shadow-sm hover:shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                                >
                                    <div>
                                        <h3 className="text-xl font-bold text-indigo-700">{panel.name}</h3>
                                        <p className="text-sm text-gray-600 mt-1">
                                            <strong>Coordinator:</strong> {panel.coordinator?.name || 'N/A'} | <strong>Type:</strong>{' '}
                                            <span className="capitalize">{panel.panelType || 'review'}</span>
                                        </p>
                                    </div>
                                    <span className="text-xs uppercase font-extrabold tracking-wider bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full">
                                        {panel.programme}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Selected Panel Header */}
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b pb-4 gap-4">
                        <div>
                            <button
                                type="button"
                                onClick={() => setSelectedPanel(null)}
                                className="mb-2 px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded text-xs transition uppercase tracking-wider"
                            >
                                ← Back to Panels
                            </button>
                            <h2 className="text-2xl font-bold text-gray-800">{selectedPanel.name} Schedule</h2>
                            <p className="text-xs text-gray-500 mt-1">
                                Coordinator: {selectedPanel.coordinator?.name || 'N/A'}
                                {Array.isArray(selectedPanel.members) && selectedPanel.members.length > 0 && (
                                    <> · Members: {selectedPanel.members.map(m => m?.name).filter(Boolean).join(', ')}</>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* Allotted Slots Timetable (Read-Only Mode, No Generate Slots) */}
                    <div className="bg-gray-50 p-6 rounded-lg shadow-inner w-full">
                        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b border-[#1e2d48] pb-4 gap-4 mb-4 min-w-0">
                            <div className="min-w-0">
                                <h3 className="text-xl font-semibold text-gray-800">Allotted Slots Timetable</h3>
                                <p className="text-xs text-gray-500 mt-1">View the free and assigned slots for this panel.</p>
                            </div>

                            {/* Slot Type Selector */}
                            <div className="flex flex-wrap bg-white p-1 rounded-md border shadow-sm gap-1 max-w-full">
                                {slotTypes.map(type => (
                                    <button
                                        key={type}
                                        type="button"
                                        onClick={() => setSelectedSlotType(type)}
                                        className={`px-3 py-1.5 rounded text-xs font-bold uppercase transition tracking-wider whitespace-nowrap ${
                                            selectedSlotType === type
                                                ? 'bg-blue-600 text-white shadow'
                                                : 'text-gray-600 hover:bg-gray-100'
                                        }`}
                                    >
                                        {type === 'viva' ? 'Viva' : type === 'review0' ? 'Review 0' : `Review ${type.replace('review', '')}`}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {loadingSlots ? (
                            <div className="text-center py-8 font-bold text-gray-500">Loading timetable slots...</div>
                        ) : filteredSlots.length === 0 ? (
                            <div className="text-center py-8 bg-white border rounded-lg text-gray-500 font-semibold shadow-sm">
                                No slots have been set for this review type yet.
                            </div>
                        ) : (
                            <div className="space-y-5">
                                {sortedDates.map(group => {
                                    const slotsForDate = [...group.slots].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
                                    const hasFN = slotsForDate.some(s => s.startTime && new Date(s.startTime).getHours() < 12);
                                    const hasAN = slotsForDate.some(s => s.startTime && new Date(s.startTime).getHours() >= 12);

                                    const dateObj = group.dateVal;
                                    const formattedDateLabel = dateObj.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
                                    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' });

                                    return (
                                        <div key={group.dateKey} className="flex flex-col md:flex-row gap-4 bg-white p-5 border rounded-lg shadow-sm">
                                            {/* Left Column: Date Box */}
                                            <div className="md:w-48 flex-shrink-0 bg-gray-50 p-4 border rounded-md flex flex-col justify-center items-center text-center">
                                                <div className="font-bold text-gray-800 text-sm">{formattedDateLabel}</div>
                                                <div className="text-xs text-gray-500 font-semibold mt-1">{dayName}</div>

                                                {/* Session Badges */}
                                                <div className="mt-3 flex gap-1.5 justify-center">
                                                    {hasFN && (
                                                        <span className="text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700" title="Forenoon">
                                                            FN
                                                        </span>
                                                    )}
                                                    {hasAN && (
                                                        <span className="text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700" title="Afternoon">
                                                            AN
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Right Column: Read-Only Slot Cards */}
                                            <div className="flex-1 min-w-0">
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                                                    {slotsForDate.map((slot, sIdx) => {
                                                        const hasTeam = !!slot.team;
                                                        const teamName = slot.team?.teamName || 'Free Slot';
                                                        const teamLeaderName = slot.team?.teamLeader?.name || '';
                                                        const guideName = slot.team?.guidePreference?.name || '—';

                                                        return (
                                                            <div key={slot._id || sIdx} className="min-w-0 w-full flex flex-col rounded-xl overflow-hidden border border-[#26354d] bg-[#162238] shadow-sm">
                                                                <div className="bg-[#1e3a8a] text-blue-100 font-bold text-[10px] text-center py-1.5 px-2 uppercase tracking-wider border-b border-blue-500/30">
                                                                    {formatPeriodLabel(slot.startTime, slot.endTime)}
                                                                </div>

                                                                {!hasTeam ? (
                                                                    <div className="flex-1 p-3 bg-emerald-500/10 text-center flex flex-col justify-center items-center min-h-[100px]">
                                                                        <div className="text-[10px] uppercase font-extrabold text-emerald-300 tracking-wider">
                                                                            Free Slot
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex-1 p-3 bg-blue-500/15 text-center flex flex-col justify-center items-center min-h-[100px] min-w-0">
                                                                        <div className="w-full min-w-0">
                                                                            <div className="font-bold text-slate-100 text-xs break-words" title={teamName}>
                                                                                {teamName}
                                                                            </div>
                                                                            {teamLeaderName && (
                                                                                <div className="text-[10px] text-slate-300 mt-1 break-words" title={`Leader: ${teamLeaderName}`}>
                                                                                    Leader: <span className="font-semibold text-slate-100">{teamLeaderName}</span>
                                                                                </div>
                                                                            )}
                                                                            <div className="text-[10px] text-blue-300 font-semibold mt-1 break-words" title={`Guide: ${guideName}`}>
                                                                                Guide: {guideName}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminManageReviewSchedules;
