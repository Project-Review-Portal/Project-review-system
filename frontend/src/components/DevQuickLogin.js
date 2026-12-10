import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
    AlertTriangleIcon,
    CheckCircleIcon,
    RefreshIcon,
    UserIcon,
    ShieldCheckIcon,
    LockIcon
} from './ui/Icons';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || 'http://localhost:3626';
const STORAGE_KEY = 'dev_quick_login_accounts';

// Parse a single CSV line respecting quoted fields and escaped quotes ("")
const parseCsvLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current.trim());
    return result;
};

const parsePasswordsCsv = (csvText) => {
    const clean = csvText.replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const usernameIdx = headers.findIndex((h) => ['username', 'email', 'email_id', 'user'].includes(h));
    const passwordIdx = headers.findIndex((h) => ['password', 'pass', 'pwd'].includes(h));
    const urlIdx = headers.findIndex((h) => h === 'url');

    if (usernameIdx === -1 || passwordIdx === -1) {
        return null; // Invalid CSV format
    }

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const username = cols[usernameIdx] || '';
        const password = cols[passwordIdx] || '';
        const url = urlIdx !== -1 ? (cols[urlIdx] || '') : '';
        if (username && password) {
            rows.push({ username, password, url });
        }
    }

    // If this looks like a full browser password export (has url column with localhost entries),
    // filter to local app URLs so unrelated personal sites aren't sent to the backend.
    if (urlIdx !== -1) {
        const host = window.location.hostname.toLowerCase();
        const matchingRows = rows.filter((r) => {
            const u = r.url.toLowerCase();
            return u.includes('localhost') || u.includes('127.0.0.1') || (host && u.includes(host));
        });
        if (matchingRows.length > 0) {
            return matchingRows.map(({ username, password }) => ({ username, password }));
        }
    }

    return rows.map(({ username, password }) => ({ username, password }));
};

const DevQuickLogin = ({ onSwitchToStandard }) => {
    const [accounts, setAccounts] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });
    const [loadingUser, setLoadingUser] = useState(null);
    const [resolving, setResolving] = useState(false);
    const [errorBanner, setErrorBanner] = useState('');
    const [rejectedList, setRejectedList] = useState([]);
    const [successBanner, setSuccessBanner] = useState('');

    // Manual add modal state
    const [showManualModal, setShowManualModal] = useState(false);
    const [manualUsername, setManualUsername] = useState('');
    const [manualPassword, setManualPassword] = useState('');
    const [manualError, setManualError] = useState('');
    const [manualLoading, setManualLoading] = useState(false);

    const fileInputRef = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
        } catch (e) {
            console.warn('Failed to save dev quick login accounts to localStorage:', e);
        }
    }, [accounts]);

    const mergeResolvedAccounts = (resolved) => {
        setAccounts((prev) => {
            const map = new Map();
            prev.forEach((acc) => map.set(acc.username.toLowerCase(), acc));
            resolved.forEach((acc) => map.set(acc.username.toLowerCase(), acc));
            return Array.from(map.values());
        });
    };

    const handleQuickLogin = async (acc) => {
        setLoadingUser(acc.username);
        setErrorBanner('');
        setSuccessBanner('');

        try {
            const res = await axios.post(`${SERVER_API_KEY}/api/auth/login`, {
                username: acc.username,
                password: acc.password
            });

            const user = res.data.user;
            const session = res.data.session;

            if (session) {
                localStorage.setItem('selectedSessionId', session._id);
                localStorage.setItem('selectedSessionName', session.name);
            }

            if (user.role === 'student' && session && session.status === 'paused') {
                setErrorBanner(`Login blocked for ${acc.name} (${acc.username}): The portal is currently paused by the administrator for this session.`);
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                setLoadingUser(null);
                return;
            }

            localStorage.setItem('token', res.data.token);
            localStorage.setItem('user', JSON.stringify(res.data.user));

            if (user.mustChangePassword) {
                navigate('/reset-password');
                return;
            }

            if (user.role === 'admin') {
                navigate('/admin-dashboard');
            } else if (user.role === 'student') {
                navigate('/student-dashboard');
            } else {
                navigate('/role-selection');
            }
        } catch (err) {
            const msg = err.response?.data?.message || 'Invalid credentials or server error.';
            setErrorBanner(`Login failed for ${acc.name || acc.username} (${acc.username}): ${msg}`);
        } finally {
            setLoadingUser(null);
        }
    };

    const handleCsvUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';

        setErrorBanner('');
        setSuccessBanner('');
        setRejectedList([]);

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const parsed = parsePasswordsCsv(event.target.result);
                if (parsed === null) {
                    setErrorBanner('Invalid CSV format. Expected headers containing "username" (or "email") and "password" (e.g., brave_passwords.csv).');
                    return;
                }
                if (parsed.length === 0) {
                    setErrorBanner('No valid username/password rows found in the uploaded CSV.');
                    return;
                }

                // Deduplicate rows before sending
                const uniqueMap = new Map();
                parsed.forEach((row) => uniqueMap.set(row.username.toLowerCase(), row));
                const credentials = Array.from(uniqueMap.values());

                setResolving(true);
                const res = await axios.post(`${SERVER_API_KEY}/api/auth/dev-resolve-credentials`, { credentials });
                const { resolved = [], rejected = [] } = res.data;

                if (resolved.length > 0) {
                    mergeResolvedAccounts(resolved);
                    setSuccessBanner(`Loaded ${resolved.length} valid account${resolved.length === 1 ? '' : 's'} from CSV.`);
                }
                if (rejected.length > 0) {
                    setRejectedList(rejected);
                    if (resolved.length === 0) {
                        setErrorBanner('None of the credentials in the CSV matched a valid account.');
                    }
                }
            } catch (err) {
                setErrorBanner(err.response?.data?.message || 'Failed to verify CSV credentials with backend.');
            } finally {
                setResolving(false);
            }
        };
        reader.readAsText(file);
    };

    const handleManualAdd = async (e) => {
        e.preventDefault();
        setManualError('');

        if (!manualUsername.trim() || !manualPassword) {
            setManualError('Both username/email and password are required.');
            return;
        }

        setManualLoading(true);
        try {
            const res = await axios.post(`${SERVER_API_KEY}/api/auth/dev-resolve-credentials`, {
                credentials: [{ username: manualUsername.trim(), password: manualPassword }]
            });
            const { resolved = [], rejected = [] } = res.data;

            if (rejected.length > 0) {
                setManualError(`${rejected[0].username}: ${rejected[0].reason}`);
                return;
            }
            if (resolved.length > 0) {
                mergeResolvedAccounts(resolved);
                setSuccessBanner(`Added ${resolved[0].name} (${resolved[0].username}) to ${resolved[0].role === 'student' ? 'Students' : resolved[0].role === 'admin' ? 'Admin' : 'Faculties'}.`);
                setManualUsername('');
                setManualPassword('');
                setShowManualModal(false);
            }
        } catch (err) {
            setManualError(err.response?.data?.message || 'Failed to verify credentials.');
        } finally {
            setManualLoading(false);
        }
    };

    const handleRemoveAccount = (e, username) => {
        e.stopPropagation();
        setAccounts((prev) => prev.filter((a) => a.username.toLowerCase() !== username.toLowerCase()));
    };

    const students = accounts.filter((a) => a.role === 'student');
    const faculties = accounts.filter((a) => ['guide', 'panel', 'coordinator', 'assistant coordinator'].includes(a.role));
    const admins = accounts.filter((a) => a.role === 'admin');

    const columns = [
        {
            key: 'students',
            title: 'Students',
            items: students,
            accent: 'border-t-emerald-500',
            badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
            btnHover: 'hover:border-emerald-400/70 hover:bg-emerald-500/10',
            icon: <UserIcon className="w-4 h-4 text-emerald-400" />
        },
        {
            key: 'faculties',
            title: 'Faculties',
            items: faculties,
            accent: 'border-t-blue-500',
            badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
            btnHover: 'hover:border-blue-400/70 hover:bg-blue-500/10',
            icon: <ShieldCheckIcon className="w-4 h-4 text-blue-400" />
        },
        {
            key: 'admin',
            title: 'Admin',
            items: admins,
            accent: 'border-t-amber-500',
            badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
            btnHover: 'hover:border-amber-400/70 hover:bg-amber-500/10',
            icon: <LockIcon className="w-4 h-4 text-amber-400" />
        }
    ];

    return (
        <div className="min-h-[100dvh] bg-mesh-pattern relative overflow-hidden px-4 sm:px-8 pt-20 pb-24">
            {/* Ambient Glow */}
            <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[450px] bg-gradient-to-b from-blue-600/20 to-transparent rounded-full blur-3xl pointer-events-none" />

            {/* Top-Right Switch Button */}
            <button
                type="button"
                onClick={onSwitchToStandard}
                className="fixed top-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-100 bg-[#162238]/90 hover:bg-blue-600 border border-[#2c4166] shadow-lg backdrop-blur-md transition active:scale-95"
            >
                <RefreshIcon className="w-3.5 h-3.5 text-blue-400" />
                <span>Standard Login</span>
            </button>

            <div className="max-w-6xl mx-auto relative z-10 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-amber-500/15 text-amber-300 border border-amber-500/30 mb-2">
                            Dev Mode · Quick Login
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                            One-Click Account Switcher
                        </h1>
                        <p className="text-xs text-slate-400 mt-1">
                            Click any user button below to sign in automatically via the backend.
                        </p>
                    </div>
                    {accounts.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setAccounts([]);
                                setErrorBanner('');
                                setRejectedList([]);
                                setSuccessBanner('');
                            }}
                            className="self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition"
                        >
                            Clear Saved ({accounts.length})
                        </button>
                    )}
                </div>

                {/* Error / Success / Rejected Credentials Notifications */}
                {errorBanner && (
                    <div className="p-4 rounded-2xl text-xs font-semibold bg-rose-50/95 border border-rose-200 text-rose-800 flex items-start justify-between gap-3 shadow-sm" role="alert">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangleIcon className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{errorBanner}</span>
                        </div>
                        <button onClick={() => setErrorBanner('')} className="text-rose-500 hover:text-rose-800 font-bold">×</button>
                    </div>
                )}

                {successBanner && (
                    <div className="p-4 rounded-2xl text-xs font-semibold bg-emerald-50/95 border border-emerald-200 text-emerald-800 flex items-start justify-between gap-3 shadow-sm" role="alert">
                        <div className="flex items-start gap-2.5">
                            <CheckCircleIcon className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{successBanner}</span>
                        </div>
                        <button onClick={() => setSuccessBanner('')} className="text-emerald-500 hover:text-emerald-800 font-bold">×</button>
                    </div>
                )}

                {rejectedList.length > 0 && (
                    <div className="p-4 rounded-2xl text-xs bg-amber-50/95 border border-amber-200 text-amber-900 shadow-sm space-y-2">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 font-bold">
                                <AlertTriangleIcon className="w-4 h-4 text-amber-600" />
                                <span>{rejectedList.length} credential{rejectedList.length === 1 ? '' : 's'} failed verification and were not added:</span>
                            </div>
                            <button onClick={() => setRejectedList([])} className="text-amber-700 hover:text-amber-950 font-bold">×</button>
                        </div>
                        <ul className="list-disc pl-6 space-y-0.5 max-h-32 overflow-y-auto text-[11px]">
                            {rejectedList.map((r, i) => (
                                <li key={i}>
                                    <span className="font-semibold">{r.username}</span> — {r.reason}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* 3-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {columns.map((col) => (
                        <div
                            key={col.key}
                            className={`liquid-glass border-t-4 ${col.accent} rounded-2xl p-5 flex flex-col max-h-[65vh]`}
                        >
                            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-700/40">
                                <div className="flex items-center gap-2">
                                    {col.icon}
                                    <h2 className="text-base font-bold text-slate-100">{col.title}</h2>
                                </div>
                                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${col.badgeClass}`}>
                                    {col.items.length}
                                </span>
                            </div>

                            {col.items.length === 0 ? (
                                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-700/50 rounded-xl">
                                    No {col.title.toLowerCase()} added yet.
                                    <br />
                                    Use <strong>Upload CSV</strong> or <strong>Add Manually</strong> below.
                                </div>
                            ) : (
                                <div className="space-y-2 overflow-y-auto pr-1">
                                    {col.items.map((acc) => {
                                        const isLoggingIn = loadingUser === acc.username;
                                        return (
                                            <div
                                                key={acc.username}
                                                onClick={() => !loadingUser && handleQuickLogin(acc)}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        if (!loadingUser) handleQuickLogin(acc);
                                                    }
                                                }}
                                                className={`group w-full p-3 rounded-xl border border-slate-700/60 bg-[#0f172a]/70 text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${col.btnHover} ${
                                                    loadingUser && !isLoggingIn ? 'opacity-50 pointer-events-none' : ''
                                                }`}
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-sm font-bold text-slate-100 truncate">
                                                        {acc.name || acc.username}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 truncate">
                                                        {acc.username}
                                                    </div>
                                                    {acc.programme && (
                                                        <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                                            {acc.programme}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                                    {isLoggingIn ? (
                                                        <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleRemoveAccount(e, acc.username)}
                                                            title="Remove from quick login"
                                                            className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 flex items-center justify-center text-sm font-bold transition"
                                                        >
                                                            ×
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {/* Bottom-Right Corner Action Buttons */}
            <div className="fixed bottom-6 right-6 z-30 flex items-center gap-3">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                />
                <button
                    type="button"
                    disabled={resolving}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-100 bg-[#162238]/95 hover:bg-[#1e2d4a] border border-[#2c4166] shadow-xl backdrop-blur-md transition active:scale-95 disabled:opacity-50"
                >
                    <span>{resolving ? 'Verifying CSV...' : 'Upload CSV'}</span>
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setManualError('');
                        setShowManualModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-xl transition active:scale-95"
                >
                    <span>+ Add Manually</span>
                </button>
            </div>

            {/* Manual Add Modal */}
            {showManualModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="liquid-glass border-t-4 border-t-blue-500 max-w-md w-full rounded-2xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-slate-100">Add Account Manually</h3>
                            <button
                                type="button"
                                onClick={() => setShowManualModal(false)}
                                className="text-slate-400 hover:text-slate-100 text-lg font-bold"
                            >
                                ×
                            </button>
                        </div>
                        <p className="text-xs text-slate-400">
                            Enter an existing user&apos;s username/email and password. It will be verified and placed into the matching column automatically.
                        </p>

                        {manualError && (
                            <div className="p-3 rounded-xl text-xs font-semibold bg-rose-50/95 border border-rose-200 text-rose-800 flex items-start gap-2">
                                <AlertTriangleIcon className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                                <span>{manualError}</span>
                            </div>
                        )}

                        <form onSubmit={handleManualAdd} className="space-y-3">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                                    Username / Email
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={manualUsername}
                                    onChange={(e) => setManualUsername(e.target.value)}
                                    placeholder="e.g. alice@univ.edu"
                                    className="neo-input block w-full px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                                    Password
                                </label>
                                <input
                                    type="password"
                                    required
                                    value={manualPassword}
                                    onChange={(e) => setManualPassword(e.target.value)}
                                    placeholder="Enter user's password"
                                    className="neo-input block w-full px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowManualModal(false)}
                                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={manualLoading}
                                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 transition disabled:opacity-50"
                                >
                                    {manualLoading ? 'Verifying...' : 'Add & Verify'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DevQuickLogin;
