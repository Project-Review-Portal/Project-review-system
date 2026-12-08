import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';

const SERVER_API_KEY= process.env.REACT_APP_SERVER_API_KEY ||"http://localhost:3626"; 

const ReviewsVivaSettings = ({ programme }) => {
    const [numReviews, setNumReviews] = useState(3);
    const [vivaRequired, setVivaRequired] = useState(true);
    const [review0Required, setReview0Required] = useState(true);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null); // { type: 'success'|'error', text: string }

    const token = localStorage.getItem('token');

    useEffect(() => {
        if (message) {
            if (message.type === 'success') {
                toast.success(message.text);
            } else {
                toast.error(message.text);
            }
            setMessage(null);
        }
    }, [message]);

    useEffect(() => {
        fetchSettings();
        // eslint-disable-next-line
    }, [programme]);

    const fetchSettings = async () => {
        setLoading(true);
        setMessage(null);
        try {
            const headers = { 
                Authorization: `Bearer ${token}`,
                ...(programme ? { 'X-Selected-Programme': programme } : {})
            };
            const res = await axios.get(`${SERVER_API_KEY}/api/admin/reviews-viva-settings`, { headers });
            const data = res.data;
            setNumReviews(data.numReviews ?? 3);
            setVivaRequired(data.vivaRequired ?? true);
            setReview0Required(data.review0Required ?? true);
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || err.message || 'Error fetching settings' });
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const headers = { 
                Authorization: `Bearer ${token}`,
                ...(programme ? { 'X-Selected-Programme': programme } : {})
            };
            const res = await axios.post(
                `${SERVER_API_KEY}/api/admin/reviews-viva-settings`,
                { numReviews, vivaRequired, review0Required },
                { headers }
            );
            const data = res.data;
            setMessage({ type: 'success', text: data.message || 'Settings saved successfully!' });
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || err.message || 'Error saving settings' });
        } finally {
            setSaving(false);
        }
    };

    // Build a preview list of slot types that would result from current settings
    const previewSlots = [];
    if (review0Required) previewSlots.push('Review 0');
    for (let i = 1; i <= numReviews; i++) previewSlots.push(`Review ${i}`);
    if (vivaRequired) previewSlots.push('Viva');

    if (loading) {
        return (
            <div className="flex justify-center items-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-2 border-blue-500 border-t-transparent"></div>
                <span className="ml-3 text-xs font-semibold text-slate-400">Loading review &amp; viva settings...</span>
            </div>
        );
    }

    return (
        <div className="max-w-xl">
            <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                Configure how many reviews are required and whether Review 0 / Viva are included for <strong className="text-slate-100">{programme || 'this programme'}</strong>. Scheduling, attendance, and marking use these rules automatically.
            </p>

            {/* Number of Reviews */}
            <div className="mb-6">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Number of Reviews
                </label>
                <div className="flex items-center space-x-4">
                    <button
                        type="button"
                        onClick={() => setNumReviews(prev => Math.max(1, prev - 1))}
                        className="w-9 h-9 rounded-lg border border-[#26354d] bg-[#162238] text-slate-100 hover:bg-[#1e2d4a] text-lg font-bold flex items-center justify-center transition"
                        disabled={numReviews <= 1}
                    >
                        −
                    </button>
                    <span className="text-3xl font-bold font-mono text-blue-400 w-10 text-center tabular-nums">
                        {numReviews}
                    </span>
                    <button
                        type="button"
                        onClick={() => setNumReviews(prev => Math.min(10, prev + 1))}
                        className="w-9 h-9 rounded-lg border border-[#26354d] bg-[#162238] text-slate-100 hover:bg-[#1e2d4a] text-lg font-bold flex items-center justify-center transition"
                        disabled={numReviews >= 10}
                    >
                        +
                    </button>
                    <span className="text-xs text-slate-400 ml-2">
                        (min 1, max 10)
                    </span>
                </div>
                <input
                    type="range"
                    min="1"
                    max="10"
                    value={numReviews}
                    onChange={e => setNumReviews(parseInt(e.target.value, 10))}
                    className="mt-3 w-full accent-blue-500"
                />
            </div>

            {/* Review 0 Required Toggle */}
            <div className="mb-4 flex items-center justify-between p-4 bg-[#162238] rounded-xl border border-[#243554]">
                <div>
                    <p className="text-sm font-bold text-slate-100">Review 0 Required</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                        Include Review 0 for initial title and scope validation.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setReview0Required(prev => !prev)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                        review0Required ? 'bg-blue-600' : 'bg-slate-700'
                    }`}
                >
                    <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            review0Required ? 'translate-x-6' : 'translate-x-1'
                        }`}
                    />
                </button>
            </div>

            {/* Viva Required Toggle */}
            <div className="mb-6 flex items-center justify-between p-4 bg-[#162238] rounded-xl border border-[#243554]">
                <div>
                    <p className="text-sm font-bold text-slate-100">Viva Required</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                        Include a final Viva evaluation slot after all project reviews.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setVivaRequired(prev => !prev)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                        vivaRequired ? 'bg-blue-600' : 'bg-slate-700'
                    }`}
                >
                    <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            vivaRequired ? 'translate-x-6' : 'translate-x-1'
                        }`}
                    />
                </button>
            </div>

            {/* Preview */}
            <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Active Review Stages</p>
                <div className="flex flex-wrap gap-2">
                    {previewSlots.map((slot, idx) => (
                        <span
                            key={idx}
                            className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                                slot === 'Viva'
                                    ? 'bg-blue-600 text-white border-blue-500'
                                    : slot === 'Review 0'
                                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/35'
                                    : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                            }`}
                        >
                            {slot}
                        </span>
                    ))}
                </div>
            </div>

            {/* Save Button */}
            <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex justify-center py-2.5 px-6 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] transition shadow-sm disabled:opacity-50"
            >
                {saving ? 'Saving...' : 'Save Review & Viva Settings'}
            </button>
        </div>
    );
};

export default ReviewsVivaSettings;
