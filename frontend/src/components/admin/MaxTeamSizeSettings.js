import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';

const SERVER_API_KEY= process.env.REACT_APP_SERVER_API_KEY ||"http://localhost:3626";

const MaxTeamSizeSettings = ({ programme }) => {
    const [maxTeamSize, setMaxTeamSize] = useState(4);
    const [currentMaxTeamSize, setCurrentMaxTeamSize] = useState(4); // tracks the last saved value
    const [reviewPeriodStartDate, setReviewPeriodStartDate] = useState('');
    const [reviewPeriodEndDate, setReviewPeriodEndDate] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        if (error) {
            toast.error(error);
            setError(null);
        }
    }, [error]);

    useEffect(() => {
        if (message) {
            toast.success(message);
            setMessage(null);
        }
    }, [message]);

    useEffect(() => {
        fetchSettings();
    }, [programme]);

    const fetchSettings = async () => {
        try {
            const token = localStorage.getItem('token');
            const headers = { 
                Authorization: `Bearer ${token}`,
                ...(programme ? { 'X-Selected-Programme': programme } : {})
            };
            const [teamSizeRes, reviewPeriodRes] = await Promise.all([
                axios.get(`${SERVER_API_KEY}/api/admin/team-size`, { headers }),
                axios.get(`${SERVER_API_KEY}/api/admin/review-period-dates`, { headers })
            ]);
            setMaxTeamSize(teamSizeRes.data.maxTeamSize);
            setCurrentMaxTeamSize(Number(teamSizeRes.data.maxTeamSize)); // sync the saved baseline
            if (reviewPeriodRes.data.startDate) {
                setReviewPeriodStartDate(new Date(reviewPeriodRes.data.startDate).toISOString().slice(0, 16));
            }
            if (reviewPeriodRes.data.endDate) {
                setReviewPeriodEndDate(new Date(reviewPeriodRes.data.endDate).toISOString().slice(0, 16));
            }
            setLoading(false);
        } catch (err) {
            console.error('Error fetching settings:', err);
            setError(err.response?.data?.message || 'Failed to fetch settings');
            setLoading(false);
        }
    };

    const handleSetMaxTeamSize = async (e) => {
        e.preventDefault();
        const newMax = Number(maxTeamSize);

        // Warn admin before decreasing — teams may be permanently disbanded
        if (newMax < currentMaxTeamSize) {
            const confirmed = window.confirm(
                `You are reducing the max team size from ${currentMaxTeamSize} to ${newMax} for ${programme || 'this programme'}.\n\n` +
                `Teams with more than ${newMax} members (including the leader) will be PERMANENTLY DISBANDED and all their data removed.\n\n` +
                `Teams with ${newMax} or fewer members will be automatically unlocked.\n\nProceed?`
            );
            if (!confirmed) return;
        }

        try {
            const token = localStorage.getItem('token');
            const headers = { 
                Authorization: `Bearer ${token}`,
                ...(programme ? { 'X-Selected-Programme': programme } : {})
            };
            const res = await axios.post(`${SERVER_API_KEY}/api/admin/team-size`, { maxTeamSize: newMax }, { headers });

            const { disbandedCount, unlockedCount } = res.data;
            let msg = `Max team size updated successfully for ${programme || 'programme'}!`;
            if (disbandedCount > 0 || unlockedCount > 0) {
                const parts = [];
                if (disbandedCount > 0) parts.push(`${disbandedCount} team(s) disbanded`);
                if (unlockedCount > 0) parts.push(`${unlockedCount} team(s) unlocked`);
                msg += ` (${parts.join(', ')})`;
            }
            setMessage(msg);
            setCurrentMaxTeamSize(newMax);
        } catch (err) {
            console.error('Error updating max team size:', err);
            setError(err.response?.data?.message || 'Failed to update max team size');
        }
    };

    if (loading) return <div className="text-sm text-slate-400 p-4">Loading team size settings...</div>;

    return (
        <div className="max-w-xl">
            <form onSubmit={handleSetMaxTeamSize} className="space-y-4">
                <div>
                    <label htmlFor="maxTeamSize" className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Maximum Members Per Team
                    </label>
                    <input
                        type="number"
                        id="maxTeamSize"
                        value={maxTeamSize}
                        onChange={(e) => setMaxTeamSize(e.target.value)}
                        className="neo-input block w-44 rounded-lg px-3.5 py-2.5 text-sm font-mono font-bold text-slate-100"
                        min="1"
                        required
                    />
                    <p className="text-xs text-slate-400 mt-1.5">
                        Currently saved limit: <span className="font-mono font-semibold text-blue-300">{currentMaxTeamSize}</span> students per team.
                    </p>
                </div>
                <button
                    type="submit"
                    className="inline-flex justify-center py-2.5 px-6 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] transition shadow-sm"
                >
                    Update Max Team Size
                </button>
            </form>
        </div>
    );
};

export default MaxTeamSizeSettings; 