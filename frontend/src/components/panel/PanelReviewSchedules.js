import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const getDynamicSlotLabel = (s) => {
    if (s.slotLabel) return s.slotLabel;
    const rawType = (s.slotType || s.type || '').toString().toLowerCase();
    if (rawType === 'viva') return 'Viva';
    if (rawType.startsWith('review')) {
        return `Review ${rawType.replace('review', '')}`;
    }
    if (s.name) {
        const n = s.name.toLowerCase();
        if (n.includes('viva')) return 'Viva';
        const match = n.match(/review\s*(\d+)/);
        if (match) return `Review ${match[1]}`;
    }
    return s.slotType || s.type || 'Review';
};

const getSlotKey = (s) => {
    const rawType = (s.slotType || s.type || '').toString().toLowerCase();
    if (rawType === 'viva') return 'viva';
    if (rawType.startsWith('review')) return rawType;
    const label = getDynamicSlotLabel(s).toLowerCase();
    if (label.includes('viva')) return 'viva';
    const match = label.match(/review\s*(\d+)/);
    if (match) return `review${match[1]}`;
    return label || 'review';
};

// Format start/end times into e.g. "09.15 AM TO 09.35 AM"
const formatPeriodLabel = (startStr, endStr) => {
    if (!startStr) return 'N/A';
    try {
        const s = new Date(startStr);
        const e = endStr ? new Date(endStr) : null;
        const pad = (n) => String(n).padStart(2, '0');

        const formatTime = (dateObj) => {
            let hours = dateObj.getHours();
            const minutes = pad(dateObj.getMinutes());
            const ampm = hours >= 12 ? 'PM' : 'AM';
            hours = hours % 12;
            hours = hours ? hours : 12;
            return `${pad(hours)}.${minutes} ${ampm}`;
        };

        if (!e) return formatTime(s);
        return `${formatTime(s)} TO ${formatTime(e)}`;
    } catch (err) {
        return 'N/A';
    }
};

const PanelScheduleSection = ({ panel, schedules }) => {
    // Determine default selected slot: prefer 'review1' if present, else first assigned, else 'all'
    const [selectedSlot, setSelectedSlot] = useState(() => {
        const assignedKeys = schedules.map(s => getSlotKey(s));
        if (assignedKeys.includes('review1')) return 'review1';
        if (assignedKeys.length > 0) return assignedKeys[0];
        return 'all';
    });

    // Review stage buttons
    const slotButtons = useMemo(() => {
        const standardButtons = [
            { key: 'review0', label: 'REVIEW 0' },
            { key: 'review1', label: 'REVIEW 1' },
            { key: 'review2', label: 'REVIEW 2' },
            { key: 'review3', label: 'REVIEW 3' },
            { key: 'viva', label: 'VIVA' }
        ];

        const buttons = [{ key: 'all', label: 'ALL' }, ...standardButtons];

        // Append any non-standard slot types if present
        schedules.forEach(s => {
            const key = getSlotKey(s);
            if (key && !buttons.some(b => b.key === key)) {
                buttons.push({ key, label: getDynamicSlotLabel(s).toUpperCase() });
            }
        });

        return buttons;
    }, [schedules]);

    // Filter schedules for this panel by selected review stage
    const filteredSlots = useMemo(() => {
        return schedules.filter(schedule => {
            if (selectedSlot !== 'all') {
                const key = getSlotKey(schedule);
                if (key !== selectedSlot) return false;
            }
            return true;
        });
    }, [schedules, selectedSlot]);

    // Group filtered slots by date
    const sortedDates = useMemo(() => {
        const dateGroupsMap = new Map();
        filteredSlots.forEach(s => {
            const rawDate = s.date || s.startTime;
            if (!rawDate) return;
            const d = new Date(rawDate);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const dateKey = `${year}-${month}-${day}`;

            if (!dateGroupsMap.has(dateKey)) {
                dateGroupsMap.set(dateKey, {
                    dateKey,
                    dateVal: d,
                    slots: []
                });
            }
            dateGroupsMap.get(dateKey).slots.push(s);
        });

        return Array.from(dateGroupsMap.values()).sort((a, b) => a.dateVal - b.dateVal);
    }, [filteredSlots]);

    return (
        <div className="au-card p-5 sm:p-6 space-y-5">
            {/* Panel Details Header */}
            <div className="bg-[#162238] border border-[#243554] rounded-xl px-4 py-3 text-xs text-slate-200 flex flex-wrap items-center gap-x-6 gap-y-1.5 font-medium">
                <div>
                    <span className="font-bold text-slate-400">Panel: </span>
                    <span className="text-blue-300 font-bold">{panel.name}</span>
                </div>
                {panel.coordinator && (
                    <div>
                        <span className="font-bold text-slate-400">Coordinator: </span>
                        <span className="text-slate-100">{panel.coordinator}</span>
                    </div>
                )}
                {panel.members && (
                    <div>
                        <span className="font-bold text-slate-400">Panel Members: </span>
                        <span className="text-slate-100">{panel.members}</span>
                    </div>
                )}
            </div>

            {/* Allotted Slots Timetable Section */}
            <div className="bg-[#0d1526] p-4 sm:p-6 rounded-xl w-full border border-[#1e2d48]">
                {/* Timetable Header with Wrapped Review Selector Buttons */}
                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b border-[#1e2d48] pb-4 gap-4 mb-5 min-w-0">
                    <div className="min-w-0">
                        <h3 className="text-xl font-bold text-slate-100">Allotted Slots Timetable</h3>
                        <p className="text-xs text-slate-400 mt-1">Review the free and assigned slots for your panels.</p>
                    </div>

                    {/* Slot Type Selector — wraps cleanly without horizontal clipping */}
                    <div className="flex flex-wrap bg-[#111b2e] p-1 rounded-lg border border-[#243554] gap-1 max-w-full">
                        {slotButtons.map(btn => (
                            <button
                                key={btn.key}
                                type="button"
                                onClick={() => setSelectedSlot(btn.key)}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase transition tracking-wider whitespace-nowrap ${
                                    selectedSlot === btn.key
                                        ? 'bg-blue-600 text-white shadow'
                                        : 'text-slate-300 hover:bg-[#1e2d4a] hover:text-white'
                                }`}
                            >
                                {btn.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Timetable Body */}
                {filteredSlots.length === 0 ? (
                    <div className="text-center py-8 bg-[#111b2e] border border-[#1e2d48] rounded-xl text-slate-400 font-semibold">
                        No slots have been set for this review type yet.
                    </div>
                ) : (
                    <div className="space-y-5">
                        {sortedDates.map(group => {
                            const slotsForDate = [...group.slots].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
                            const hasFN = slotsForDate.some(s => s.startTime && new Date(s.startTime).getHours() < 12);
                            const hasAN = slotsForDate.some(s => s.startTime && new Date(s.startTime).getHours() >= 12);

                            const dateObj = group.dateVal;
                            const formattedDateLabel = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                            const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'long' });

                            return (
                                <div key={group.dateKey} className="flex flex-col md:flex-row gap-4 bg-[#111b2e] p-4 sm:p-5 border border-[#1e2d48] rounded-xl">
                                    {/* Left Column: Date Box */}
                                    <div className="md:w-44 flex-shrink-0 bg-[#162238] p-4 border border-[#243554] rounded-lg flex flex-col justify-center items-center text-center">
                                        <div className="font-bold text-slate-100 text-sm">{formattedDateLabel}</div>
                                        <div className="text-xs text-slate-400 font-semibold mt-1">{dayName}</div>

                                        {/* Session Badges */}
                                        <div className="mt-3 flex gap-1.5 justify-center">
                                            {hasFN && (
                                                <span className="text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/35" title="Forenoon">
                                                    FN
                                                </span>
                                            )}
                                            {hasAN && (
                                                <span className="text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/35" title="Afternoon">
                                                    AN
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Right Column: Clean Responsive Grid (zero overlap / collision) */}
                                    <div className="flex-1 min-w-0">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                                            {slotsForDate.map((slot, sIdx) => {
                                                const hasTeam = !!slot.team && (slot.team.teamName || typeof slot.team === 'string');
                                                const teamName = slot.team?.teamName || (typeof slot.team === 'string' ? slot.team : 'Free Slot');
                                                const guideName = slot.team?.guidePreference?.name || '—';

                                                // Extract team members and roll numbers (username)
                                                const teamLeader = slot.team?.teamLeader;
                                                const rawMembers = Array.isArray(slot.team?.members) ? slot.team.members : [];
                                                const membersWithRoll = [];
                                                if (teamLeader?.name) {
                                                    membersWithRoll.push({
                                                        name: teamLeader.name,
                                                        rollNo: teamLeader.username || ''
                                                    });
                                                }
                                                rawMembers.forEach(m => {
                                                    if (!m?.name) return;
                                                    const isDuplicate = membersWithRoll.some(
                                                        existing => existing.name === m.name || (m.username && existing.rollNo === m.username)
                                                    );
                                                    if (!isDuplicate) {
                                                        membersWithRoll.push({
                                                            name: m.name,
                                                            rollNo: m.username || ''
                                                        });
                                                    }
                                                });

                                                return (
                                                    <div key={sIdx} className="min-w-0 w-full flex flex-col rounded-xl overflow-hidden border border-[#26354d] bg-[#162238] shadow-sm">
                                                        {/* Period Header */}
                                                        <div className="bg-[#1e3a8a] text-blue-100 font-bold text-[11px] text-center py-2 px-3 uppercase tracking-wider border-b border-blue-500/30">
                                                            {formatPeriodLabel(slot.startTime, slot.endTime)}
                                                        </div>

                                                        {/* Card Body */}
                                                        {!hasTeam ? (
                                                            <div className="flex-1 p-4 bg-emerald-500/10 text-center flex flex-col justify-center items-center min-h-[120px]">
                                                                <div className="text-[10px] uppercase font-extrabold text-emerald-300 tracking-wider">
                                                                    FREE SLOT
                                                                </div>
                                                                <div className="text-xs text-slate-400 mt-2">
                                                                    Guide: —
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="flex-1 p-4 text-center flex flex-col justify-between items-center min-h-[120px] min-w-0">
                                                                <div className="w-full min-w-0">
                                                                    <div className="text-[10px] uppercase font-extrabold text-blue-400 tracking-wider">
                                                                        ASSIGNED TEAM
                                                                    </div>
                                                                    <div className="font-bold text-slate-100 text-sm mt-1 break-words" title={teamName}>
                                                                        {teamName}
                                                                    </div>

                                                                    {membersWithRoll.length > 0 && (
                                                                        <div className="my-2.5 space-y-1.5 w-full text-center">
                                                                            {membersWithRoll.map((m, mIdx) => (
                                                                                <div
                                                                                    key={mIdx}
                                                                                    className="text-xs text-slate-300 leading-snug break-words"
                                                                                    title={`${m.name} ${m.rollNo ? `(${m.rollNo})` : ''}`}
                                                                                >
                                                                                    <span className="font-semibold text-slate-100 block">{m.name}</span>
                                                                                    {m.rollNo && (
                                                                                        <span className="text-slate-400 font-mono text-[10px] break-all block">({m.rollNo})</span>
                                                                                    )}
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                <div className="text-xs text-blue-300 font-semibold mt-2 pt-2 border-t border-[#243554] w-full break-words" title={`Guide: ${guideName}`}>
                                                                    Guide: {guideName}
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
    );
};

const PanelReviewSchedules = () => {
    const [user, setUser] = useState(null);
    const [reviewSchedules, setReviewSchedules] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
            setUser(JSON.parse(storedUser));
        }
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const token = localStorage.getItem('token');
            const [schedulesRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/panels/review-schedules`, { headers: { Authorization: `Bearer ${token}` } }),
                axios.get(`${SERVER_API_KEY}/api/auth/profile`, { headers: { Authorization: `Bearer ${token}` } })
            ]);
            const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
            const selectedProgramme = storedUser.programme;
            let fetchedSchedules = schedulesRes.data || [];
            if (selectedProgramme) {
                fetchedSchedules = fetchedSchedules.filter(sch => sch.team?.programme?.toLowerCase() === selectedProgramme?.toLowerCase());
            }
            setReviewSchedules(fetchedSchedules);
            setLoading(false);
        } catch (err) {
            console.error('Error fetching data:', err);
            setError(err.response?.data?.message || 'Failed to fetch data');
            setLoading(false);
        }
    };

    const isExternal = user?.memberType === 'external';

    // Base filtered schedules (external examiners only see viva)
    const baseSchedules = useMemo(() => {
        if (!isExternal) return reviewSchedules;
        return reviewSchedules.filter(s => {
            const slotLabel = (s.slotLabel || '').toString().toLowerCase();
            const slotType = (s.slotType || s.type || '').toString().toLowerCase();
            const name = (s.name || '').toString().toLowerCase();
            return slotLabel === 'viva' || slotType === 'viva' || name.includes('viva');
        });
    }, [reviewSchedules, isExternal]);

    // Group schedules by panel
    const panelsList = useMemo(() => {
        const map = new Map();
        baseSchedules.forEach(schedule => {
            const pId = schedule.panel?._id ? String(schedule.panel._id) : (schedule.panel?.name || 'unassigned');
            if (!map.has(pId)) {
                const members = Array.isArray(schedule.panel?.members)
                    ? schedule.panel.members.map(m => m?.name).filter(Boolean).join(', ')
                    : '';
                const coordinator = schedule.panel?.coordinator?.name || '';
                const name = schedule.panel?.name || 'Unassigned Panel';
                map.set(pId, {
                    id: pId,
                    name,
                    coordinator,
                    members,
                    schedules: []
                });
            }
            map.get(pId).schedules.push(schedule);
        });
        return Array.from(map.values());
    }, [baseSchedules]);

    if (loading) return <div className="text-center p-4">Loading review schedules...</div>;
    if (error) return <div className="text-red-500 p-4">{error}</div>;

    if (user && !['panel', 'guide', 'admin'].includes(user.role)) {
        return (
            <div className="bg-white p-6 rounded-lg shadow text-center">
                <h2 className="text-2xl font-bold mb-4">Unauthorized Access</h2>
                <p className="text-red-500">You do not have permission to view this page.</p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                    <h2 className="text-xl font-bold text-gray-800">Panel Review Schedules</h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Assigned Review Timetable &amp; Schedules
                    </p>
                </div>
            </div>

            {panelsList.length === 0 ? (
                <div className="text-center py-10 text-xs text-gray-500 bg-white border border-dashed border-gray-300 rounded-lg shadow-sm">
                    No review schedules assigned to your panel yet.
                </div>
            ) : (
                panelsList.map(panelItem => (
                    <PanelScheduleSection
                        key={panelItem.id}
                        panel={panelItem}
                        schedules={panelItem.schedules}
                    />
                ))
            )}
        </div>
    );
};

export default PanelReviewSchedules;
