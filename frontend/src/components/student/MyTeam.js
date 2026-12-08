import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';
import { LockIcon, UserIcon, CheckCircleIcon } from '../ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || "http://localhost:3626";

const MyTeam = () => {
    const [team, setTeam] = useState(null);
    const [loading, setLoading] = useState(true);
    const [apiError, setApiError] = useState('');
    const [noTeamFound, setNoTeamFound] = useState(false);

    // Member management states
    const [availableStudents, setAvailableStudents] = useState([]);
    const [filteredStudents, setFilteredStudents] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [maxTeamSize, setMaxTeamSize] = useState(4);
    const [inviteError, setInviteError] = useState('');
    const [inviteSuccess, setInviteSuccess] = useState('');

    const user = JSON.parse(localStorage.getItem('user'));

    useEffect(() => {
        if (apiError) {
            toast.error(apiError);
            setApiError('');
        }
    }, [apiError]);

    useEffect(() => {
        if (inviteError) {
            toast.error(inviteError);
            setInviteError('');
        }
    }, [inviteError]);

    useEffect(() => {
        if (inviteSuccess) {
            toast.success(inviteSuccess);
            setInviteSuccess('');
        }
    }, [inviteSuccess]);
    const currentUserId = user?._id || user?.id;

    // Memoize fetchMyTeam using useCallback to fix the dependency warning safely
    const fetchMyTeam = useCallback(async () => {
        setLoading(true);
        setApiError('');
        setNoTeamFound(false);
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                setApiError('Authentication token not found.');
                setLoading(false);
                return;
            }

            const [teamRes, sizeRes, studentsRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/teams/my-team`, {
                    headers: { Authorization: `Bearer ${token}` }
                }).catch(err => {
                    if (err.response && err.response.status === 404) {
                        return { data: null };
                    }
                    throw err;
                }),
                axios.get(`${SERVER_API_KEY}/api/teams/max-team-size`, {
                    headers: { Authorization: `Bearer ${token}` }
                }),
                axios.get(`${SERVER_API_KEY}/api/teams/available-students`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
            ]);

            if (teamRes.data) {
                setTeam(teamRes.data);
            } else {
                setNoTeamFound(true);
                setTeam(null);
            }

            if (sizeRes.data && sizeRes.data.maxTeamSize) {
                setMaxTeamSize(sizeRes.data.maxTeamSize);
            }

            if (studentsRes.data) {
                setAvailableStudents(studentsRes.data);
                setFilteredStudents(studentsRes.data);
            }
        } catch (err) {
            console.error('Error fetching team data:', err);
            setApiError(err.response?.data?.message || 'Failed to fetch team data.');
        } finally {
            setLoading(false);
        }
    }, []); // Empty array because it only depends on component state setters

    // Safely add fetchMyTeam to the dependency array now
    useEffect(() => {
        fetchMyTeam();
    }, [fetchMyTeam]);

    useEffect(() => {
        if (searchQuery.trim() === '') {
            setFilteredStudents(availableStudents);
        } else {
            const query = searchQuery.toLowerCase();
            const filtered = availableStudents.filter(student =>
                (student.username || '').toLowerCase().includes(query) ||
                (student.name || '').toLowerCase().includes(query)
            );
            setFilteredStudents(filtered);
        }
    }, [searchQuery, availableStudents]);

    const handleInviteMember = async (studentId) => {
        setInviteError('');
        setInviteSuccess('');
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post(`${SERVER_API_KEY}/api/teams/invite`, {
                studentId
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setInviteSuccess(res.data.message || 'Invitation sent successfully!');
            setSearchQuery('');
            fetchMyTeam();
        } catch (err) {
            setInviteError(err.response?.data?.message || 'Failed to invite member.');
        }
    };

    const handleRemoveMember = async (studentId) => {
        setInviteError('');
        setInviteSuccess('');
        if (!window.confirm('Are you sure you want to remove or revoke this invitation?')) {
            return;
        }
        try {
            const token = localStorage.getItem('token');
            await axios.post(`${SERVER_API_KEY}/api/teams/remove-member`, {
                studentId
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setInviteSuccess('Member/Invitation cleared successfully!');
            fetchMyTeam();
        } catch (err) {
            setInviteError(err.response?.data?.message || 'Failed to remove member.');
        }
    };

    const handleDeleteTeam = async () => {
        if (!window.confirm('Are you sure you want to disband this team? All members and pending requests will be removed.')) {
            return;
        }
        try {
            const token = localStorage.getItem('token');
            await axios.delete(`${SERVER_API_KEY}/api/teams/my-team`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            alert('Team disbanded successfully!');
            window.location.reload();
        } catch (err) {
            setApiError(err.response?.data?.message || 'Failed to disband team.');
        }
    };

    const handleRequestLock = async () => {
        setInviteError('');
        setInviteSuccess('');

        const isSoloTeam = acceptedMembersOnly.length === 0;
        const confirmationMessage = isSoloTeam
            ? 'Are you sure you want to lock and finalize your solo team? You cannot add members after locking.'
            : 'Are you sure you want to lock the team? Once locked, you cannot modify members.';

        if (!window.confirm(confirmationMessage)) {
            return;
        }
        try {
            const token = localStorage.getItem('token');
            const res = await axios.post(`${SERVER_API_KEY}/api/teams/request-lock`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setInviteSuccess(res.data.message || 'Lock operation completed successfully!');
            fetchMyTeam();
        } catch (err) {
            setInviteError(err.response?.data?.message || 'Failed to process lock request.');
        }
    };

    if (loading) {
        return <div className="flex justify-center items-center h-64"><div className="text-lg text-gray-600">Loading...</div></div>;
    }

    if (apiError) {
        return <div className="bg-white p-6 rounded-lg shadow text-red-600">Error: {apiError}</div>;
    }

    if (noTeamFound || !team) {
        return (
            <div className="bg-white p-6 rounded-lg shadow">
                <h2 className="text-xl font-semibold mb-4">My Team</h2>
                <p className="text-gray-600">You are not currently part of any team.</p>
                <p className="text-gray-500 mt-2">
                    Please go to <b>Team Formation</b> to create or join a team.
                </p>
            </div>
        );
    }

    const isLeader = team.teamLeader?._id === currentUserId;
    const memberList = team.memberStatus && team.memberStatus.length > 0
        ? team.memberStatus
        : team.members.map(m => ({ user: m, status: 'accepted' }));

    const activeMembers = memberList.filter(m => m.status === 'accepted' || m.status === 'pending');
    const acceptedMembersOnly = memberList.filter(m => m.status === 'accepted');
    const pendingMembersOnly = memberList.filter(m => m.status === 'pending');
    const rejectedMembers = memberList.filter(m => m.status === 'rejected');

    const canLockTeam = pendingMembersOnly.length === 0;

    return (
        <div className="max-w-5xl mx-auto space-y-5 pb-12">
            {/* Page Title + Lock Status Pill */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">My Team</h1>
                <div className="flex items-center gap-2 flex-wrap">
                    {team.isLocked && maxTeamSize !== 1 && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#162238] text-slate-300 text-xs font-semibold rounded-full border border-[#26354d]">
                            <LockIcon className="w-3.5 h-3.5 text-blue-400" />
                            <span>Team Locked &amp; Finalized</span>
                        </span>
                    )}
                    {maxTeamSize === 1 && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-500/15 text-blue-300 text-xs font-semibold rounded-full border border-blue-500/35">
                            <UserIcon className="w-3.5 h-3.5" />
                            <span>Solo Team</span>
                        </span>
                    )}
                    {!team.isLocked && !canLockTeam && maxTeamSize !== 1 && (
                        <span className="px-3 py-1 bg-sky-500/15 text-sky-300 text-xs font-semibold rounded-full border border-sky-500/35">
                            Has Pending Invites
                        </span>
                    )}
                    {!team.isLocked && canLockTeam && maxTeamSize !== 1 && (
                        <span className="px-3 py-1 bg-emerald-500/15 text-emerald-300 text-xs font-semibold rounded-full border border-emerald-500/35">
                            Ready to Lock
                        </span>
                    )}
                </div>
            </div>

            {/* Highlighted Team Details Card with Blue Left Accent */}
            <div className="au-card-accent p-5 sm:p-6">
                <span className="text-xs font-semibold text-blue-400 block mb-1">Team Details</span>
                <h2 className="text-lg sm:text-xl font-bold text-slate-100">Team Name: {team.teamName}</h2>
                <div className="flex flex-wrap gap-2 mt-2.5">
                    {team.programme && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#162238] border border-[#26354d] text-xs text-slate-300">
                            Programme: <strong className="text-slate-100">{team.programme}</strong>
                        </span>
                    )}
                </div>
            </div>

            {/* Notice Banner when Locked */}
            {team.isLocked && maxTeamSize !== 1 && (
                <div className="p-4 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-200 flex items-start gap-3">
                    <LockIcon className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm leading-relaxed">
                        <strong className="font-bold text-white">Team Finalized —</strong> This team is locked. Members and settings cannot be altered without administrative approval.
                    </p>
                </div>
            )}

            {maxTeamSize === 1 && (
                <div className="p-4 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-200 flex items-start gap-3">
                    <UserIcon className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm leading-relaxed">
                        <strong className="font-bold text-white">Solo Team Finalized —</strong> Team is formed with only that student.
                    </p>
                </div>
            )}

            {!team.isLocked && isLeader && canLockTeam && (
                <div className="p-4 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-200 space-y-2.5">
                    <div className="flex items-center gap-2 font-bold text-sm text-white">
                        <LockIcon className="w-4 h-4 text-blue-400" />
                        <span>Finalize Team Setup</span>
                    </div>
                    <p className="text-xs sm:text-sm">
                        {acceptedMembersOnly.length === 0
                            ? "You don't have any accepted team members. Locking now will instantly finalize this as a Solo Project."
                            : "All invited members have accepted. You can lock and finalize this team setup. Once locked, no more members can be added or removed."
                        }
                    </p>
                    <button
                        onClick={handleRequestLock}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs"
                    >
                        {acceptedMembersOnly.length === 0 ? 'Lock Team Instantly' : 'Lock Team'}
                    </button>
                </div>
            )}

            {!team.isLocked && isLeader && !canLockTeam && (
                <div className="p-4 bg-rose-500/15 text-rose-200 border border-rose-500/35 rounded-xl text-sm space-y-1">
                    <strong>Lock Blocked:</strong> You have <b>{pendingMembersOnly.length} pending invitation(s)</b> out to other students.
                    <p className="text-xs text-slate-300">You must wait for them to Accept/Decline, or revoke the invite below before you can lock this team.</p>
                </div>
            )}

            {/* Team Members Card */}
            <div className="au-card p-5 sm:p-6 space-y-3">
                <h3 className="text-base font-bold text-slate-100">Team Members</h3>
                <ul className="space-y-2.5">
                    <li className="flex items-center justify-between p-3 rounded-lg bg-[#162238] border border-[#243554]">
                        <span className="text-sm font-medium text-slate-100">
                            <span className="text-slate-400">Leader:</span> {team.teamLeader?.name} <span className="font-mono text-xs text-slate-400">({team.teamLeader?.username})</span>
                        </span>
                        <span className="text-xs bg-blue-600/25 text-blue-300 border border-blue-500/35 px-2.5 py-0.5 rounded-full font-semibold">Team Leader</span>
                    </li>
                    {activeMembers.map(m => (
                        <li key={m.user?._id} className="flex items-center justify-between p-3 rounded-lg bg-[#162238] border border-[#243554]">
                            <span className="text-sm text-slate-100">
                                <span className="text-slate-400">Member:</span> {m.user?.name} <span className="font-mono text-xs text-slate-400">({m.user?.username})</span>
                            </span>
                            <div className="flex items-center space-x-3">
                                <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                                    m.status === 'accepted'
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                        : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                                }`}>
                                    {m.status === 'pending' ? 'Pending Response' : 'Accepted'}
                                </span>

                                {isLeader && !team.isLocked && (
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveMember(m.user?._id)}
                                        className="text-xs text-rose-300 hover:text-rose-200 font-semibold focus:outline-none border border-transparent hover:border-rose-500/30 px-2 py-0.5 rounded"
                                    >
                                        {m.status === 'pending' ? 'Revoke Invite' : 'Remove'}
                                    </button>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            </div>

            {rejectedMembers.length > 0 && (
                <div className="au-card p-5 space-y-3 bg-rose-500/10 border-rose-500/30">
                    <h3 className="text-base font-bold text-rose-300">Declined Invitations</h3>
                    <ul className="space-y-2">
                        {rejectedMembers.map(m => (
                            <li key={m.user?._id} className="flex items-center justify-between p-3 rounded-lg bg-[#162238] border border-rose-500/30">
                                <span className="text-sm text-slate-100">{m.user?.name} ({m.user?.username})</span>
                                <div className="flex items-center space-x-3">
                                    <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/35">
                                        Declined
                                    </span>
                                    {isLeader && !team.isLocked && (
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveMember(m.user?._id)}
                                            className="text-xs text-rose-300 hover:text-rose-200 font-semibold focus:outline-none"
                                        >
                                            Clear
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {isLeader && !team.isLocked && activeMembers.length + 1 < maxTeamSize && (
                <div className="au-card p-5 sm:p-6 space-y-3">
                    <h3 className="text-base font-bold text-slate-100">Invite More Members ({activeMembers.length + 1}/{maxTeamSize})</h3>
                    <div className="flex space-x-2">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search available students by roll number or name..."
                            className="neo-input flex-1 px-3.5 py-2 rounded-lg text-sm text-slate-100"
                        />
                    </div>
                    <div className="border border-[#243554] rounded-lg p-2 max-h-40 overflow-y-auto bg-[#0d1526]">
                        {filteredStudents.length === 0 ? (
                            <p className="text-slate-400 text-center py-2 text-sm">No students found</p>
                        ) : (
                            filteredStudents.map(student => (
                                <div key={student._id} className="flex items-center justify-between p-2 hover:bg-[#162238] rounded-md text-sm transition">
                                    <span className="text-slate-100">{student.name} <span className="font-mono text-xs text-slate-400">({student.username})</span></span>
                                    <button
                                        type="button"
                                        onClick={() => handleInviteMember(student._id)}
                                        className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-xs font-semibold transition"
                                    >
                                        Invite
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {team.guidePreference && (
                <div className="au-card p-5 sm:p-6 space-y-2">
                    <h3 className="text-base font-bold text-slate-100">Project Guide</h3>
                    <p className="text-sm text-slate-400">
                        Guide: <strong className="text-slate-100">{team.guidePreference.name}</strong>
                    </p>
                    <div className="flex items-center gap-2 text-sm text-slate-400">
                        <span>Approval Status:</span>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            team.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                : team.status === 'rejected'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                                : 'bg-blue-500/15 text-blue-300 border-blue-500/35'
                        }`}>
                            {team.status === 'approved' && <CheckCircleIcon className="w-3.5 h-3.5" />}
                            <span>{team.status === 'approved' ? 'Approved by Guide' : team.status}</span>
                        </span>
                    </div>
                </div>
            )}

            {isLeader && !team.isLocked && (
                <div className="pt-2 flex justify-end">
                    <button
                        onClick={handleDeleteTeam}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                        Disband Team
                    </button>
                </div>
            )}
        </div>
    );
};

export default MyTeam;