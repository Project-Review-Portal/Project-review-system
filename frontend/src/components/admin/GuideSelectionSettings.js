import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';

const SERVER_API_KEY= process.env.REACT_APP_SERVER_API_KEY ||"http://localhost:3626";

// Converts a UTC date string from DB into "YYYY-MM-DDTHH:mm" in LOCAL timezone
// This is what datetime-local input expects
const toLocalDateTimeInput = (utcString) => {
    if (!utcString) return '';
    const date = new Date(utcString);
    // getFullYear/Month/Date/Hours/Minutes all use local timezone automatically
    const yyyy = date.getFullYear();
    const MM   = String(date.getMonth() + 1).padStart(2, '0');
    const dd   = String(date.getDate()).padStart(2, '0');
    const hh   = String(date.getHours()).padStart(2, '0');
    const mm   = String(date.getMinutes()).padStart(2, '0');
    return `${yyyy}-${MM}-${dd}T${hh}:${mm}`;
};

// Formats a "YYYY-MM-DDTHH:mm" local string into a readable display string
const toDisplayString = (localDTString) => {
    if (!localDTString) return '—';
    const date = new Date(localDTString);
    return date.toLocaleString('en-IN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
    });
};

const GuideSelectionSettings = ({ programme }) => {
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate]     = useState('');
    const [saved, setSaved]         = useState(null); // what's actually in DB
    const [message, setMessage]     = useState('');
    const [error, setError]         = useState('');
    const [loading, setLoading]     = useState(false);

    const token = localStorage.getItem('token');
    const headers = { 
        Authorization: `Bearer ${token}`,
        ...(programme ? { 'X-Selected-Programme': programme } : {})
    };

    useEffect(() => {
        if (error) {
            toast.error(error);
            setError('');
        }
    }, [error]);

    useEffect(() => {
        if (message) {
            toast.success(message);
            setMessage('');
        }
    }, [message]);

    useEffect(() => {
        fetchCurrentSettings();
    }, [programme]);

    const fetchCurrentSettings = async () => {
        try {
            if (!token) { setError('Authentication token not found'); return; }
            const response = await axios.get(`${SERVER_API_KEY}/api/admin/guide-selection-dates`, { headers });
            const { startDate: s, endDate: e } = response.data;

            // ✅ Use local timezone conversion — NOT .toISOString() which gives UTC
            const localStart = toLocalDateTimeInput(s);
            const localEnd   = toLocalDateTimeInput(e);

            setStartDate(localStart);
            setEndDate(localEnd);
            setSaved({ start: localStart, end: localEnd });
            setError('');
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to fetch current settings');
            console.error('Error fetching settings:', err);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');

        if (!startDate || !endDate) {
            setError('Both start and end dates are required');
            return;
        }
        if (new Date(startDate) >= new Date(endDate)) {
            setError('End date must be after start date');
            return;
        }

        setLoading(true);
        try {
            if (!token) { setError('Authentication token not found'); return; }

            // Send as ISO string — new Date(localString) correctly converts
            // local time back to UTC for storage
            await axios.post(`${SERVER_API_KEY}/api/admin/guide-selection-dates`,
                {
                    startDate: new Date(startDate).toISOString(),
                    endDate:   new Date(endDate).toISOString()
                },
                { headers }
            );

            setSaved({ start: startDate, end: endDate });
            setMessage(`Guide selection dates updated successfully for ${programme || 'programme'}!`);
            setTimeout(() => setMessage(''), 4000);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to update settings');
            console.error('Error updating settings:', err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-xl">
            {saved && (saved.start || saved.end) && (
                <div className="mb-4 p-3 rounded-lg bg-blue-500/15 border border-blue-500/35 text-xs text-blue-200">
                    <span className="font-semibold text-blue-300">Current Window:</span>{' '}
                    <span className="font-mono">{toDisplayString(saved.start)}</span> to <span className="font-mono">{toDisplayString(saved.end)}</span>
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label htmlFor="startDate" className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Start Date and Time
                    </label>
                    <input
                        type="datetime-local"
                        id="startDate"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="neo-input block w-full rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-100"
                        required
                    />
                </div>

                <div>
                    <label htmlFor="endDate" className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        End Date and Time
                    </label>
                    <input
                        type="datetime-local"
                        id="endDate"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="neo-input block w-full rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-100"
                        required
                    />
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex justify-center py-2.5 px-6 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] transition shadow-sm disabled:opacity-50"
                >
                    {loading ? 'Saving...' : 'Update Guide Selection Dates'}
                </button>
            </form>
        </div>
    );
};

export default GuideSelectionSettings;
