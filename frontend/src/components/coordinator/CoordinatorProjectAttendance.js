import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';
import SpotlightCard from '../ui/SpotlightCard';
import AnimatedNumber from '../ui/AnimatedNumber';
import StatusBadge from '../ui/StatusBadge';
import { 
  ClockIcon, 
  UsersIcon, 
  SearchIcon, 
  FilterIcon, 
  CheckCircleIcon, 
  AlertTriangleIcon,
  ShieldCheckIcon,
  SparklesIcon
} from '../ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || 'http://localhost:3626';

const CoordinatorProjectAttendance = () => {
    const [totalHoursInput, setTotalHoursInput] = useState('');
    const [configuredHours, setConfiguredHours] = useState(0);
    const [programme, setProgramme] = useState('');
    const [sessionName, setSessionName] = useState('');
    const [teamsSummary, setTeamsSummary] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'eligible' | 'shortage'

    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };

    useEffect(() => {
        const storedSession = localStorage.getItem('selectedSessionName') || 'Current Session';
        setSessionName(storedSession);
        fetchAttendanceData();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const fetchAttendanceData = async () => {
        try {
            setLoading(true);
            const [hoursRes, summaryRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/panels/coordinator/attendance-hours`, { headers }),
                axios.get(`${SERVER_API_KEY}/api/panels/coordinator/project-attendance-summary`, { headers })
            ]);

            const currentTotal = hoursRes.data.totalAttendanceHours || 0;
            setConfiguredHours(currentTotal);
            setTotalHoursInput(currentTotal > 0 ? currentTotal : '');
            setProgramme(hoursRes.data.programme || user.programme || 'B.E. CSE');

            setTeamsSummary(summaryRes.data.teams || []);
        } catch (err) {
            console.error('Error fetching coordinator attendance data:', err);
            toast.error(err.response?.data?.message || 'Failed to load attendance configuration');
        } finally {
            setLoading(false);
        }
    };

    const handleSaveTotalHours = async (e) => {
        if (e) e.preventDefault();
        const parsed = Number(totalHoursInput);
        if (isNaN(parsed) || parsed < 0) {
            toast.error('Please enter a valid positive number of hours (e.g. 40, 45, 30, 35).');
            return;
        }

        try {
            setSaving(true);
            const res = await axios.post(`${SERVER_API_KEY}/api/panels/coordinator/attendance-hours`, {
                totalAttendanceHours: parsed,
                programme
            }, { headers });

            toast.success(res.data.message || `Total attendance hours set to ${parsed} hours.`);
            setConfiguredHours(parsed);
            // Refresh summary to reflect recalculated percentages
            const summaryRes = await axios.get(`${SERVER_API_KEY}/api/panels/coordinator/project-attendance-summary`, { headers });
            setTeamsSummary(summaryRes.data.teams || []);
        } catch (err) {
            console.error('Error saving total attendance hours:', err);
            toast.error(err.response?.data?.message || 'Failed to save total attendance hours.');
        } finally {
            setSaving(false);
        }
    };

    // Flatten student records for table viewing & filtering
    const allStudentsList = [];
    teamsSummary.forEach(team => {
        (team.students || []).forEach(student => {
            allStudentsList.push({
                ...student,
                teamName: team.teamName,
                teamId: team.teamId,
                guideName: team.guide?.name || 'Unassigned',
                panelName: team.panel?.name || 'Unassigned'
            });
        });
    });

    const filteredStudents = allStudentsList.filter(student => {
        const matchesSearch =
            student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            student.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
            student.teamName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            student.guideName.toLowerCase().includes(searchTerm.toLowerCase());

        if (!matchesSearch) return false;

        const isEligible = (student.attendancePercentage || 0) >= 75;
        if (statusFilter === 'eligible') return isEligible;
        if (statusFilter === 'shortage') return !isEligible;
        return true;
    });

    // Statistical summary
    const totalStudentsCount = allStudentsList.length;
    const eligibleCount = allStudentsList.filter(s => (s.attendancePercentage || 0) >= 75).length;
    const shortageCount = totalStudentsCount - eligibleCount;
    const avgAttendance = totalStudentsCount > 0
        ? Number((allStudentsList.reduce((acc, s) => acc + (s.attendancePercentage || 0), 0) / totalStudentsCount).toFixed(1))
        : 0;

    if (loading) {
        return (
            <div className="flex flex-col justify-center items-center py-28 text-slate-400 font-medium space-y-3">
                <div className="w-7 h-7 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold tracking-wider uppercase">Loading Project Attendance Records...</span>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-20">
            {/* Header Section (Hero Architecture) */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
                <div className="space-y-1.5 z-10">
                    <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                            Project Attendance Management
                        </h1>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-600/20 border border-blue-500/40 text-blue-300 shadow-xs">
                            <ShieldCheckIcon className="w-3.5 h-3.5 text-blue-400" />
                            <span>{programme || 'B.E. CSE'}</span>
                        </span>
                    </div>
                </div>

                <div className="bg-[#162238] border border-[#26354d] rounded-xl p-4 sm:text-right shadow-xs min-w-[210px] z-10">
                    <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest block">Active Session</span>
                    <span className="text-sm font-bold text-slate-100 block mt-0.5">{sessionName}</span>
                </div>
            </div>

            {/* Total Attendance Hours Config Card (SpotlightCard) */}
            <SpotlightCard className="p-6 sm:p-8">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/35 text-blue-400 flex items-center justify-center">
                                <ClockIcon className="w-4 h-4" />
                            </div>
                            <h2 className="text-lg font-bold text-slate-100 tracking-tight">
                                Mandatory Project Attendance Benchmark
                            </h2>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl leading-relaxed">
                            Specify total required hours. Guide records recalculate real-time percentages instantaneously.
                        </p>
                    </div>

                    <div className="px-5 py-3 rounded-xl bg-blue-500/15 border border-blue-500/35 text-center sm:text-right shadow-xs">
                        <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block">Current Benchmark</span>
                        <span className="text-2xl font-black text-blue-300 mt-0.5 block font-mono tabular-nums">
                            {configuredHours > 0 ? `${configuredHours} hrs` : 'Not Set'}
                        </span>
                    </div>
                </div>

                <form onSubmit={handleSaveTotalHours} className="mt-6 pt-6 border-t border-[#1e2d48] flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-4">
                    {/* Input & Action (Presets removed cleanly per request) */}
                    <div className="flex items-center gap-3 flex-wrap">
                        <div className="relative w-44">
                            <input
                                type="number"
                                min="0"
                                max="500"
                                placeholder="e.g. 45"
                                value={totalHoursInput}
                                onChange={(e) => setTotalHoursInput(e.target.value)}
                                className="neo-input w-full pl-3.5 pr-12 py-2 rounded-xl text-sm font-bold text-slate-100 placeholder-slate-500 font-mono"
                            />
                            <span className="absolute right-3.5 top-2.5 text-xs text-slate-400 font-bold uppercase">hrs</span>
                        </div>
                        <button
                            type="submit"
                            disabled={saving || !totalHoursInput}
                            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white active:scale-[0.98] transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex items-center gap-2"
                        >
                            {saving ? (
                                <>
                                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <SparklesIcon className="w-3.5 h-3.5 text-blue-200" />
                                    <span>Upload Benchmark</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </SpotlightCard>

            {/* Live Metrics Bento Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <SpotlightCard className="p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Teams</span>
                        <UsersIcon className="w-4 h-4 text-slate-400" />
                    </div>
                    <div className="text-3xl font-black text-slate-100 mt-2 font-mono tabular-nums">
                        <AnimatedNumber value={teamsSummary.length} />
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium mt-1 block">Active guided groups</span>
                </SpotlightCard>

                <SpotlightCard className="p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Candidates</span>
                        <UsersIcon className="w-4 h-4 text-slate-400" />
                    </div>
                    <div className="text-3xl font-black text-slate-100 mt-2 font-mono tabular-nums">
                        <AnimatedNumber value={totalStudentsCount} />
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium mt-1 block">Enrolled project students</span>
                </SpotlightCard>

                <SpotlightCard className="p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">Average Attendance</span>
                        <ClockIcon className="w-4 h-4 text-blue-400" />
                    </div>
                    <div className="text-3xl font-black text-blue-300 mt-2 flex items-baseline font-mono tabular-nums">
                        <AnimatedNumber value={avgAttendance} decimals={1} />
                        <span className="text-lg font-bold ml-0.5">%</span>
                    </div>
                    <span className="text-[11px] text-blue-400/80 font-medium mt-1 block">Cohort mean percentage</span>
                </SpotlightCard>

                <SpotlightCard className="p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Eligible (&ge;75%)</span>
                        <CheckCircleIcon className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="text-3xl font-black text-emerald-300 mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                        <AnimatedNumber value={eligibleCount} />
                        <span className="text-xs font-semibold text-rose-400 font-sans">
                            ({shortageCount} shortage)
                        </span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium mt-1 block">Viva exam clearance</span>
                </SpotlightCard>
            </div>

            {/* Attendance Records Table */}
            <div className="liquid-glass rounded-2xl overflow-hidden">
                {/* Search & Filter Header */}
                <div className="p-5 border-b border-[#1e2d48] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-[#162238]">
                    <div className="relative flex-1 max-w-md">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                            <SearchIcon className="w-4 h-4" />
                        </div>
                        <input
                            type="text"
                            placeholder="Search candidate, register no, team, or guide..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="neo-input w-full pl-10 pr-4 py-2 rounded-xl text-xs font-medium text-slate-100 placeholder-slate-500"
                        />
                    </div>

                    <div className="flex items-center gap-2.5">
                        <FilterIcon className="w-4 h-4 text-slate-400" />
                        <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Filter:</span>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="neo-input text-xs font-semibold rounded-xl px-3 py-2 text-slate-100 focus:outline-none cursor-pointer"
                        >
                            <option value="all">All Records ({allStudentsList.length})</option>
                            <option value="eligible">Eligible (&ge; 75%) ({eligibleCount})</option>
                            <option value="shortage">Shortage (&lt; 75%) ({shortageCount})</option>
                        </select>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#1e2d48] text-left text-xs">
                        <thead className="bg-[#162238] text-slate-400 font-bold uppercase tracking-wider">
                            <tr>
                                <th className="px-6 py-4">Student Details</th>
                                <th className="px-6 py-4">Register Number</th>
                                <th className="px-6 py-4">Team &amp; Guide</th>
                                <th className="px-6 py-4 text-center">Attended / Benchmark</th>
                                <th className="px-6 py-4 text-center">Progress %</th>
                                <th className="px-6 py-4 text-center">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1e2d48] bg-[#111b2e] font-medium text-slate-300">
                            {filteredStudents.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="text-center py-12 text-slate-400 font-medium">
                                        <AlertTriangleIcon className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                                        No student attendance records match the selected filter criteria.
                                    </td>
                                </tr>
                            ) : (
                                filteredStudents.map((st, idx) => {
                                    const pct = st.attendancePercentage || 0;
                                    const isEligible = pct >= 75;
                                    return (
                                        <tr key={`${st.studentId}-${idx}`} className="hover:bg-[#182640] transition-colors">
                                            <td className="px-6 py-4">
                                                <div className="font-bold text-slate-100 text-sm tracking-tight">{st.name}</div>
                                                {st.isLeader && (
                                                    <span className="inline-block mt-0.5 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-600/25 text-blue-300 border border-blue-500/35">
                                                        Leader
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 font-mono text-slate-300 font-semibold tabular-nums">{st.username}</td>
                                            <td className="px-6 py-4">
                                                <div className="font-bold text-slate-100">{st.teamName}</div>
                                                <div className="text-[11px] text-slate-400 font-medium">Guide: {st.guideName}</div>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <span className="font-black text-slate-100 text-sm font-mono tabular-nums">{st.attendedHours}</span>
                                                <span className="text-slate-400 font-medium font-mono"> / {configuredHours} hrs</span>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="flex items-center justify-center gap-2.5">
                                                    <div className="w-20 bg-[#0b1120] border border-[#1e2d48] rounded-full h-2 overflow-hidden">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-700 ease-out ${
                                                                pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-blue-500' : 'bg-rose-500'
                                                            }`}
                                                            style={{ width: `${Math.min(pct, 100)}%` }}
                                                        />
                                                    </div>
                                                    <span className="font-black text-xs text-slate-100 font-mono tabular-nums">{pct}%</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <StatusBadge 
                                                    type={isEligible ? 'success' : 'error'}
                                                    label={isEligible ? 'Eligible' : 'Shortage'}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default CoordinatorProjectAttendance;
