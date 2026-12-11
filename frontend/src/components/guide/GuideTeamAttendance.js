import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLocation } from 'react-router-dom';
import { toast } from '../../utils/toast';
import { 
  UsersIcon, 
  CheckCircleIcon, 
  AlertTriangleIcon, 
  ShieldCheckIcon
} from '../ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || 'http://localhost:3626';

const formatStageLabel = (slot) => {
    if (!slot) return '';
    if (slot === 'viva') return 'Viva';
    if (slot.startsWith('review')) return `Review ${slot.replace('review', '')}`;
    return slot;
};

const GuideTeamAttendance = () => {
    const location = useLocation();
    const [teams, setTeams] = useState([]);
    const [validSlotTypes, setValidSlotTypes] = useState(['review0', 'review1', 'review2', 'review3', 'viva']);
    const [reviewAttendanceHours, setReviewAttendanceHours] = useState({});
    const [totalAttendanceHours, setTotalAttendanceHours] = useState(0);
    const [loading, setLoading] = useState(true);
    const [savingTeamId, setSavingTeamId] = useState(null);
    const [localAttendance, setLocalAttendance] = useState({}); // { [teamId]: { [studentId]: { [slot]: hours } } }

    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };

    // Check if a specific teamId was passed in query
    const searchParams = new URLSearchParams(location.search);
    const targetTeamId = searchParams.get('teamId');

    useEffect(() => {
        fetchTeamAttendance();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const fetchTeamAttendance = async () => {
        try {
            setLoading(true);
            const res = await axios.get(`${SERVER_API_KEY}/api/guide/team-attendance`, { headers });
            const fetchedTeams = res.data.teams || [];
            const slots = res.data.validSlotTypes || ['review0', 'review1', 'review2', 'review3', 'viva'];
            const stageMaxMap = res.data.reviewAttendanceHours || {};
            const benchmarkHours = res.data.totalAttendanceHours || 0;

            setTeams(fetchedTeams);
            setValidSlotTypes(slots);
            setReviewAttendanceHours(stageMaxMap);
            setTotalAttendanceHours(benchmarkHours);

            // Initialize local input state from fetched data
            const initialMap = {};
            fetchedTeams.forEach(team => {
                const teamSlots = team.validSlotTypes || slots;
                initialMap[team._id] = {};
                (team.students || []).forEach(student => {
                    initialMap[team._id][student.studentId] = {};
                    teamSlots.forEach(slot => {
                        initialMap[team._id][student.studentId][slot] = student.reviewHours?.[slot] ?? 0;
                    });
                });
            });
            setLocalAttendance(initialMap);
        } catch (err) {
            console.error('Error fetching team attendance:', err);
            toast.error(err.response?.data?.message || 'Failed to load team attendance.');
        } finally {
            setLoading(false);
        }
    };

    const handleStageHourChange = (teamId, studentId, slot, value) => {
        const numVal = value === '' ? '' : Math.max(0, Number(value));
        setLocalAttendance(prev => ({
            ...prev,
            [teamId]: {
                ...(prev[teamId] || {}),
                [studentId]: {
                    ...((prev[teamId] || {})[studentId] || {}),
                    [slot]: numVal
                }
            }
        }));
    };

    const handleSetTeamAllHours = (teamId, mode) => {
        const team = teams.find(t => t._id === teamId);
        if (!team) return;
        const teamSlots = team.validSlotTypes || validSlotTypes;
        const teamMaxMap = team.reviewAttendanceHours || reviewAttendanceHours;

        const newTeamHours = {};
        (team.students || []).forEach(s => {
            newTeamHours[s.studentId] = {};
            teamSlots.forEach(slot => {
                const maxVal = Number(teamMaxMap[slot] || 0);
                newTeamHours[s.studentId][slot] = mode === 'full'
                    ? maxVal
                    : Number((maxVal / 2).toFixed(1));
            });
        });

        setLocalAttendance(prev => ({
            ...prev,
            [teamId]: newTeamHours
        }));
    };

    const handleSaveTeam = async (teamId) => {
        const team = teams.find(t => t._id === teamId);
        if (!team) return;

        const teamSlots = team.validSlotTypes || validSlotTypes;
        const teamTotalMax = team.totalAttendanceHours ?? totalAttendanceHours;
        const teamHours = localAttendance[teamId] || {};
        const studentAttendances = (team.students || []).map(s => {
            const studentStageMap = teamHours[s.studentId] || {};
            const reviewHours = {};
            teamSlots.forEach(slot => {
                reviewHours[slot] = Math.max(0, Number(studentStageMap[slot] || 0));
            });
            return {
                studentId: s.studentId,
                reviewHours
            };
        });

        try {
            setSavingTeamId(teamId);
            const res = await axios.post(`${SERVER_API_KEY}/api/guide/team-attendance`, {
                teamId,
                studentAttendances
            }, { headers });

            toast.success(res.data.message || `Attendance for ${team.teamName} saved successfully.`);
            // Update local teams state with updated stage hours and percentages
            setTeams(prevTeams => prevTeams.map(t => {
                if (t._id !== teamId) return t;
                return {
                    ...t,
                    lastUpdated: new Date().toISOString(),
                    students: t.students.map(s => {
                        const studentStageMap = teamHours[s.studentId] || {};
                        const reviewHours = {};
                        let newHours = 0;
                        teamSlots.forEach(slot => {
                            const val = Math.max(0, Number(studentStageMap[slot] || 0));
                            reviewHours[slot] = val;
                            newHours += val;
                        });
                        const newPct = teamTotalMax > 0
                            ? Math.min(100, Number(((newHours / teamTotalMax) * 100).toFixed(2)))
                            : 0;
                        return {
                            ...s,
                            reviewHours,
                            attendedHours: newHours,
                            attendancePercentage: newPct
                        };
                    })
                };
            }));
        } catch (err) {
            console.error('Error saving team attendance:', err);
            toast.error(err.response?.data?.message || 'Failed to save attendance.');
        } finally {
            setSavingTeamId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col justify-center items-center py-28 text-slate-400 font-medium space-y-3">
                <div className="w-7 h-7 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold tracking-wider uppercase">Loading Supervised Team Rosters...</span>
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-20">
            {/* Header Section */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
                <div className="space-y-1.5 z-10">
                    <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                            Team Attendance Management
                        </h1>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-600/20 border border-blue-500/40 text-blue-300 shadow-xs">
                            <ShieldCheckIcon className="w-3.5 h-3.5 text-blue-400" />
                            <span>Guide Supervision</span>
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 max-w-2xl leading-relaxed">
                        Log student attended hours for each guided group. Percentages compute dynamically against the coordinator&apos;s mandatory benchmark.
                    </p>
                </div>
            </div>

            {/* Coordinator Benchmark Notice */}
            {totalAttendanceHours === 0 && (
                <div className="p-4 rounded-2xl bg-[#11203d] border border-blue-500/40 text-blue-200 text-xs flex items-start gap-3 shadow-xs">
                    <AlertTriangleIcon className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                        <strong className="font-bold text-blue-100">Coordinator Benchmark Pending:</strong> Total attendance hours have not yet been configured by the coordinator for this programme. You can still input and save attended hours now; percentages will automatically compute once the benchmark is uploaded.
                    </div>
                </div>
            )}

            {/* Empty State */}
            {teams.length === 0 ? (
                <div className="bg-[#111b2e] border border-[#1e3050] rounded-3xl p-12 text-center max-w-md mx-auto">
                    <div className="w-14 h-14 rounded-2xl bg-[#162238] border border-[#243b61] flex items-center justify-center text-blue-400 mx-auto mb-3">
                        <UsersIcon className="w-7 h-7" />
                    </div>
                    <h3 className="text-base font-extrabold text-slate-100">No Approved Teams Found</h3>
                    <p className="text-xs text-blue-200/70 mt-1">
                        You do not currently have any approved teams assigned to guide in this session and programme.
                    </p>
                </div>
            ) : (
                <div className="space-y-6">
                    {teams.map(team => {
                        const isTargeted = targetTeamId && targetTeamId === team._id;
                        const isSaving = savingTeamId === team._id;
                        const teamSlots = team.validSlotTypes || validSlotTypes;
                        const teamMaxMap = team.reviewAttendanceHours || reviewAttendanceHours;
                        const teamTotalMax = team.totalAttendanceHours ?? totalAttendanceHours;
                        const halfTotalHours = Number(
                            teamSlots.reduce((sum, slot) => sum + Number(((teamMaxMap[slot] || 0) / 2).toFixed(1)), 0).toFixed(1)
                        );
                        return (
                            <div
                                key={team._id}
                                className={`bg-[#111b2e] border border-[#1e3050] rounded-3xl transition-all duration-300 overflow-hidden shadow-lg ${
                                    isTargeted ? 'ring-2 ring-blue-500/60 border-blue-500' : ''
                                }`}
                            >
                                {/* Team Card Header */}
                                <div className="p-5 sm:p-6 bg-[#162238] border-b border-[#213558] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-center gap-3.5 flex-wrap">
                                        <div className="w-11 h-11 rounded-2xl bg-[#0d1526] border border-blue-500/35 text-blue-400 flex items-center justify-center shadow-xs">
                                            <UsersIcon className="w-5 h-5 text-blue-400" />
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-black text-slate-100 tracking-tight">{team.teamName}</h2>
                                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                                                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-600/20 border border-blue-500/35 text-blue-300">
                                                    {team.programme}
                                                </span>
                                                {team.panel && (
                                                    <span className="text-xs text-blue-200/80 font-medium">
                                                        Panel: <strong className="text-blue-100 font-semibold">{team.panel.name}</strong>
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Team Quick Fill Controls */}
                                    {teamTotalMax > 0 && (
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[10px] font-bold text-blue-300/80 uppercase tracking-wider">Team Fill:</span>
                                            <button
                                                type="button"
                                                onClick={() => handleSetTeamAllHours(team._id, 'full')}
                                                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-[#0d1526] border border-[#2a4370] text-blue-200 hover:bg-blue-600 hover:border-blue-500 hover:text-white active:scale-95 transition shadow-xs font-mono"
                                            >
                                                All Full ({teamTotalMax}h)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleSetTeamAllHours(team._id, 'half')}
                                                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-[#0d1526] border border-[#2a4370] text-blue-200 hover:bg-blue-600 hover:border-blue-500 hover:text-white active:scale-95 transition shadow-xs font-mono"
                                            >
                                                All Half ({halfTotalHours}h)
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Students Table */}
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-[#1e3050] text-left text-xs">
                                        <thead className="bg-[#0e182b] text-blue-300 font-bold uppercase tracking-wider">
                                            <tr>
                                                <th className="px-6 py-4">Student Member</th>
                                                <th className="px-6 py-4">Register Number</th>
                                                {teamSlots.map((slot) => (
                                                    <th key={slot} className="px-4 py-4 whitespace-nowrap">
                                                        <div>{formatStageLabel(slot)}</div>
                                                        {teamMaxMap[slot] > 0 && (
                                                            <div className="text-[10px] font-medium text-blue-300/70 lowercase mt-0.5 font-mono">
                                                                max {teamMaxMap[slot]} hrs
                                                            </div>
                                                        )}
                                                    </th>
                                                ))}
                                                <th className="px-6 py-4 text-center whitespace-nowrap">Total Hours</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#1e3050] bg-[#111b2e] font-medium text-blue-100">
                                            {(team.students || []).map(student => {
                                                const studentStageMap = localAttendance[team._id]?.[student.studentId] || student.reviewHours || {};
                                                const liveTotal = Number(
                                                    teamSlots.reduce((sum, slot) => {
                                                        const num = Number(studentStageMap[slot] || 0);
                                                        return sum + (isNaN(num) || num < 0 ? 0 : num);
                                                    }, 0).toFixed(2)
                                                );
                                                const livePct = teamTotalMax > 0
                                                    ? Math.min(100, Number(((liveTotal / teamTotalMax) * 100).toFixed(1)))
                                                    : 0;

                                                return (
                                                    <tr key={student.studentId} className="hover:bg-[#172642] transition-colors">
                                                        <td className="px-6 py-4">
                                                            <div className="font-extrabold text-slate-100 text-sm tracking-tight">{student.name}</div>
                                                            {student.isLeader && (
                                                                <span className="inline-block mt-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-600/25 border border-blue-500/40 text-blue-300">
                                                                    Leader
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-4 font-mono font-semibold text-blue-200 tabular-nums whitespace-nowrap">
                                                            {student.username}
                                                        </td>
                                                        {teamSlots.map((slot) => {
                                                            const stageMax = Number(teamMaxMap[slot] || 0);
                                                            const currentVal = studentStageMap[slot] ?? 0;
                                                            return (
                                                                <td key={slot} className="px-4 py-4 whitespace-nowrap">
                                                                    <div className="flex items-center gap-1.5">
                                                                        <input
                                                                            type="number"
                                                                            min="0"
                                                                            max={stageMax > 0 ? stageMax : 500}
                                                                            step="0.5"
                                                                            value={currentVal}
                                                                            onChange={(e) => handleStageHourChange(team._id, student.studentId, slot, e.target.value)}
                                                                            className="neo-input w-20 px-2.5 py-1.5 rounded-xl text-sm font-black text-slate-100 font-mono"
                                                                        />
                                                                        {stageMax > 0 && (
                                                                            <span className="text-[11px] text-blue-300/80 font-semibold font-mono">
                                                                                / {stageMax}h
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            );
                                                        })}
                                                        <td className="px-6 py-4 text-center whitespace-nowrap">
                                                            <div className="font-mono">
                                                                <span className="font-black text-slate-100 text-sm tabular-nums">{liveTotal}</span>
                                                                {teamTotalMax > 0 && (
                                                                    <span className="text-xs text-blue-300/80 font-semibold"> / {teamTotalMax} hrs</span>
                                                                )}
                                                            </div>
                                                            {teamTotalMax > 0 && (
                                                                <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full font-mono ${
                                                                    livePct >= 75
                                                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                                                                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                                                                }`}>
                                                                    {livePct}%
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Save Bar */}
                                <div className="p-4 sm:p-5 bg-[#162238] border-t border-[#213558] flex flex-col sm:flex-row items-center justify-between gap-3">
                                    <span className="text-xs text-blue-300/75 font-mono">
                                        Last synchronized: {team.lastUpdated ? new Date(team.lastUpdated).toLocaleString() : 'Never'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleSaveTeam(team._id)}
                                        disabled={isSaving}
                                        className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.98] transition-all shadow-md shadow-blue-950/50 hover:shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                                    >
                                        {isSaving ? (
                                            <>
                                                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                                <span>Synchronizing...</span>
                                            </>
                                        ) : (
                                            <>
                                                <CheckCircleIcon className="w-4 h-4 text-blue-200" />
                                                <span>Save Attendance for {team.teamName}</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default GuideTeamAttendance;
