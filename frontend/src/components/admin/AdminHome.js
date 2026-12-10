import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../utils/toast';
import { CalendarIcon, LockIcon, ArrowRightIcon } from '../ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const MONTHS = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
];

const AdminHome = () => {
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentSessionId, setCurrentSessionId] = useState(null);
    const navigate = useNavigate();

    // Modal state for Add/Edit Session
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSession, setEditingSession] = useState(null);
    const [formData, setFormData] = useState({
        startMonth: 7,
        startYear: new Date().getFullYear(),
        endMonth: 11,
        endYear: new Date().getFullYear(),
        semesterType: 'odd',
        isManualCurrent: false,
        isManualAdvanced: false
    });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        // Clear any previously selected session context on the session-switching home screen
        localStorage.removeItem('selectedSessionId');
        localStorage.removeItem('selectedSessionName');
        localStorage.removeItem('isSessionReadOnly');
        fetchSessions();
    }, []);

    const fetchSessions = async () => {
        try {
            setLoading(true);
            const token = localStorage.getItem('token');
            const res = await axios.get(`${SERVER_API_KEY}/api/sessions`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSessions(res.data.sessions || []);
            setCurrentSessionId(res.data.currentSessionId);
        } catch (err) {
            console.error('Error fetching sessions:', err);
            toast.error(err.response?.data?.message || 'Failed to fetch sessions');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('selectedSessionId');
        localStorage.removeItem('selectedSessionName');
        window.location.href = '/';
    };

    const openAddModal = () => {
        const now = new Date();
        const curYear = now.getFullYear();
        setEditingSession(null);
        setFormData({
            startMonth: 7,
            startYear: curYear,
            endMonth: 11,
            endYear: curYear,
            semesterType: 'odd',
            isManualCurrent: false,
            isManualAdvanced: false
        });
        setIsModalOpen(true);
    };

    const openEditModal = (s, e) => {
        e.stopPropagation();
        setEditingSession(s);
        setFormData({
            startMonth: s.startMonth,
            startYear: s.startYear,
            endMonth: s.endMonth,
            endYear: s.endYear,
            semesterType: s.semesterType || 'odd',
            isManualCurrent: !!s.isManualCurrent,
            isManualAdvanced: !!s.isManualAdvanced
        });
        setIsModalOpen(true);
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        const token = localStorage.getItem('token');
        const headers = { Authorization: `Bearer ${token}` };

        try {
            if (editingSession) {
                const res = await axios.put(`${SERVER_API_KEY}/api/sessions/${editingSession._id}`, formData, { headers });
                toast.success(res.data.message || 'Session updated successfully');
            } else {
                const res = await axios.post(`${SERVER_API_KEY}/api/sessions`, formData, { headers });
                toast.success(res.data.message || 'Session created successfully');
            }
            setIsModalOpen(false);
            await fetchSessions();
        } catch (err) {
            console.error('Error saving session:', err);
            toast.error(err.response?.data?.message || 'Failed to save session');
        } finally {
            setSubmitting(false);
        }
    };

    const handleToggleStatus = async (s, e) => {
        e.stopPropagation();
        const token = localStorage.getItem('token');
        try {
            const res = await axios.patch(
                `${SERVER_API_KEY}/api/sessions/${s._id}/toggle-status`,
                {},
                { headers: { Authorization: `Bearer ${token}` } }
            );
            toast.success(res.data.message);
            await fetchSessions();
        } catch (err) {
            console.error('Error toggling session status:', err);
            toast.error(err.response?.data?.message || 'Failed to toggle session status');
        }
    };

    const handleDeleteSession = async (s, e) => {
        e.stopPropagation();
        if (!window.confirm(`Are you sure you want to delete session "${s.name}"? This action cannot be undone.`)) {
            return;
        }

        const token = localStorage.getItem('token');
        try {
            const res = await axios.delete(`${SERVER_API_KEY}/api/sessions/${s._id}?force=true`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            toast.success(res.data.message);
            await fetchSessions();
        } catch (err) {
            console.error('Error deleting session:', err);
            toast.error(err.response?.data?.message || 'Failed to delete session');
        }
    };

    const handleSelectSession = (s) => {
        localStorage.setItem('selectedSessionId', s._id);
        localStorage.setItem('selectedSessionName', s.name);
        const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
        storedUser.session = s._id;
        localStorage.setItem('user', JSON.stringify(storedUser));
        navigate(`/admin-dashboard/session/${s._id}`);
    };

    const ListItem = ({ title, subtitle, icon, color, onClick }) => (
        <button
            onClick={onClick}
            className={`group w-full relative flex items-center p-4 rounded-xl shadow border text-left transition-all duration-300 hover:scale-[1.01] hover:shadow-md ${color} mb-3`}
        >
            <div className="text-3xl mr-4">{icon}</div>
            <div className="flex-1">
                <div className="text-lg font-bold text-gray-800">{title}</div>
                {subtitle && <div className="text-sm text-gray-500">{subtitle}</div>}
            </div>
            <div className="text-gray-400 text-xl group-hover:translate-x-1 transition-transform">→</div>
        </button>
    );

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-12">
            {/* Dark Navy & Blue Header */}
            <div className="au-card-accent p-6 sm:p-8 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
                <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-400 block mb-1">
                        System Administration
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
                        Admin Control Panel
                    </h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Select an academic session context to manage programmes, faculty limits, panels, and reviews.
                    </p>
                </div>
                <button
                    onClick={openAddModal}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition shadow-sm flex items-center gap-2 self-start sm:self-auto active:scale-[0.98]"
                >
                    <span>+ Add Session</span>
                </button>
            </div>

            {/* Sessions List */}
            <div className="au-card p-6 space-y-4">
                <div className="border-b border-[#1e2d48] pb-3">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">Academic Sessions</h2>
                    <p className="text-xs text-slate-400 mt-0.5">Select a semester term below to configure its programmes and global limits.</p>
                </div>

                {loading ? (
                    <div className="text-slate-400 text-sm animate-pulse p-4">Loading academic sessions...</div>
                ) : sessions.length === 0 ? (
                    <div className="p-10 text-center bg-[#0d1526] border border-dashed border-[#26354d] rounded-xl text-slate-400">
                        <div className="w-12 h-12 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center mx-auto mb-3">
                            <CalendarIcon className="w-5 h-5" />
                        </div>
                        <div className="font-bold text-slate-100 mb-1">No sessions added yet</div>
                        <p className="text-xs text-slate-400 mb-4">Add your first academic semester session to get started.</p>
                        <button
                            onClick={openAddModal}
                            className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-xs font-semibold transition"
                        >
                            Create First Session
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col gap-3">
                        {sessions.map(s => {
                            return (
                                <div
                                    key={s._id}
                                    onClick={() => handleSelectSession(s)}
                                    className={`w-full rounded-xl p-4 transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 border ${
                                        s.isCurrent
                                            ? 'bg-[#162238] border-blue-500/45 border-l-4 border-l-blue-500 hover:border-blue-400'
                                            : s.isAdvanced
                                            ? 'bg-[#131e33] border-[#26354d] border-l-4 border-l-sky-400 hover:border-sky-400/70'
                                            : 'bg-[#111b2e] border-[#1e2d48] hover:border-blue-500/50'
                                    }`}
                                >
                                    <div className="flex items-start gap-3.5 flex-1">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                            s.isCurrent
                                                ? 'bg-blue-600/25 border border-blue-500/40 text-blue-400'
                                                : 'bg-[#162238] text-blue-300 border border-[#26354d]'
                                        }`}>
                                            <CalendarIcon className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-base font-bold text-slate-100">{s.name}</span>
                                                {s.isCurrent && (
                                                    <span className="px-2.5 py-0.5 text-[11px] font-bold bg-blue-500/20 text-blue-300 rounded-full border border-blue-500/35">
                                                        Current
                                                    </span>
                                                )}
                                                {s.isAdvanced && (
                                                    <span className="px-2.5 py-0.5 text-[11px] font-bold bg-sky-500/20 text-sky-300 rounded-full border border-sky-500/35">
                                                        Advanced
                                                    </span>
                                                )}
                                                {s.isReadOnly && (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold bg-slate-700/40 text-slate-300 rounded-full border border-slate-600/50">
                                                        <LockIcon className="w-3 h-3" />
                                                        Read-Only
                                                    </span>
                                                )}
                                                <span className="px-2.5 py-0.5 text-[11px] font-medium bg-[#0d1526] text-slate-300 rounded-full border border-[#26354d]">
                                                    {s.semesterType === 'odd' ? 'Odd Semester' : 'Even Semester'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Session Controls & Actions */}
                                    <div className="flex items-center gap-2 flex-wrap" onClick={e => e.stopPropagation()}>
                                        <button
                                            type="button"
                                            onClick={(e) => openEditModal(s, e)}
                                            className="px-3 py-1.5 bg-[#162238] text-slate-200 border border-[#2c4166] rounded-lg text-xs font-semibold hover:bg-[#1e2d4a] transition"
                                        >
                                            Edit
                                        </button>

                                        <button
                                            type="button"
                                            onClick={(e) => handleDeleteSession(s, e)}
                                            className="px-3 py-1.5 bg-rose-500/15 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-semibold hover:bg-rose-500/25 transition"
                                        >
                                            Delete
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => handleSelectSession(s)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-500 transition"
                                        >
                                            <span>Open</span>
                                            <ArrowRightIcon className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Add / Edit Session Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl">
                        <div className="flex justify-between items-center mb-4 border-b pb-3">
                            <h3 className="text-xl font-bold text-gray-800">
                                {editingSession ? 'Edit Academic Session' : 'Create Academic Session'}
                            </h3>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-gray-400 hover:text-gray-600 text-xl font-bold"
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={handleFormSubmit} className="space-y-4">
                            {/* Start Duration */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                                    Start Duration (Month & Year)
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <select
                                        value={formData.startMonth}
                                        onChange={e => setFormData({ ...formData, startMonth: parseInt(e.target.value, 10) })}
                                        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                        required
                                    >
                                        {MONTHS.map(m => (
                                            <option key={m.value} value={m.value}>{m.label}</option>
                                        ))}
                                    </select>
                                    <input
                                        type="number"
                                        min="2000"
                                        max="2100"
                                        value={formData.startYear}
                                        onChange={e => setFormData({ ...formData, startYear: parseInt(e.target.value, 10) })}
                                        placeholder="Start Year (e.g. 2025)"
                                        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                        required
                                    />
                                </div>
                            </div>

                            {/* End Duration */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                                    End Duration (Month & Year)
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <select
                                        value={formData.endMonth}
                                        onChange={e => setFormData({ ...formData, endMonth: parseInt(e.target.value, 10) })}
                                        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                        required
                                    >
                                        {MONTHS.map(m => (
                                            <option key={m.value} value={m.value}>{m.label}</option>
                                        ))}
                                    </select>
                                    <input
                                        type="number"
                                        min="2000"
                                        max="2100"
                                        value={formData.endYear}
                                        onChange={e => setFormData({ ...formData, endYear: parseInt(e.target.value, 10) })}
                                        placeholder="End Year (e.g. 2025)"
                                        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Semester Type */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                                    Semester Type
                                </label>
                                <select
                                    value={formData.semesterType}
                                    onChange={e => setFormData({ ...formData, semesterType: e.target.value })}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-purple-500 focus:outline-none"
                                >
                                    <option value="odd">Odd Semester </option>
                                    <option value="even">Even Semester </option>
                                </select>
                                <p className="text-xs text-gray-400 mt-1">
                                    {formData.semesterType === 'even'
                                        ? 'Even semester automatically adds B.E. CSE to Programs Offered (removable).'
                                        : 'Odd semester starts with no default programs; add PG programs in Programs Offered.'}
                                </p>
                            </div>

                            {/* Access Tier: Current Session */}
                            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    id="manualCurrent"
                                    checked={formData.isManualCurrent}
                                    disabled={formData.isManualAdvanced}
                                    onChange={e => {
                                        const checked = e.target.checked;
                                        setFormData({
                                            ...formData,
                                            isManualCurrent: checked,
                                            isManualAdvanced: checked ? false : formData.isManualAdvanced
                                        });
                                    }}
                                    className="rounded text-amber-600 focus:ring-amber-500 h-4 w-4"
                                />
                                <label htmlFor="manualCurrent" className="text-xs text-gray-800 cursor-pointer font-medium">
                                    ⭐ Set as Current Session (Primary active semester for review activities)
                                </label>
                            </div>

                            {/* Access Tier: Advanced Session */}
                            <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    id="manualAdvanced"
                                    checked={formData.isManualAdvanced}
                                    disabled={formData.isManualCurrent}
                                    onChange={e => {
                                        const checked = e.target.checked;
                                        setFormData({
                                            ...formData,
                                            isManualAdvanced: checked,
                                            isManualCurrent: checked ? false : formData.isManualCurrent
                                        });
                                    }}
                                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                                />
                                <label htmlFor="manualAdvanced" className="text-xs text-gray-800 cursor-pointer font-medium">
                                    🚀 Set as Advanced Session (Secondary active semester with full read-write access)
                                </label>
                            </div>

                            <div className="flex justify-end gap-3 pt-3 border-t">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="px-5 py-2 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 disabled:opacity-50"
                                >
                                    {submitting ? 'Saving…' : editingSession ? 'Update Session' : 'Create Session'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminHome;
