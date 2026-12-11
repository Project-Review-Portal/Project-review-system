import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { toast } from '../../utils/toast';

const SERVER_API_KEY = process.env.REACT_APP_SERVER_API_KEY || 'http://localhost:3626';

const formatSlotTitle = (slot) => {
    if (!slot) return '';
    if (slot === 'viva') return 'Viva Panel';
    if (slot.startsWith('review')) {
        return `Review ${slot.replace('review', '')}`;
    }
    return slot.charAt(0).toUpperCase() + slot.slice(1);
};

const CoordinatorDownloads = () => {
    const [slotTypes, setSlotTypes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [downloadingKey, setDownloadingKey] = useState(null);

    const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    const programme = storedUser?.programme || '';
    const activePanelName = localStorage.getItem('selectedPanelName') || 'Active Panel';

    useEffect(() => {
        const fetchSettings = async () => {
            setLoading(true);
            try {
                const token = localStorage.getItem('token');
                const res = await axios.get(`${SERVER_API_KEY}/api/auth/review-settings`, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                        ...(programme ? { 'x-selected-programme': programme } : {})
                    }
                });
                const slots = res.data?.validSlotTypes || ['review0', 'review1', 'review2', 'review3', 'viva'];
                setSlotTypes(slots);
            } catch (err) {
                console.error('Error fetching review settings for Downloads:', err);
                toast.error(err.response?.data?.message || 'Failed to load review stages.');
                setSlotTypes(['review0', 'review1', 'review2', 'review3', 'viva']);
            } finally {
                setLoading(false);
            }
        };
        fetchSettings();
    }, [programme]);

    const handleDownload = async (slot, kind) => {
        const key = `${slot}-${kind}`;
        setDownloadingKey(key);
        try {
            const token = localStorage.getItem('token');
            const endpoint = kind === 'attendance'
                ? `${SERVER_API_KEY}/api/panels/coordinator/download-attendance`
                : `${SERVER_API_KEY}/api/panels/coordinator/download-marks`;

            const res = await axios.get(endpoint, {
                params: {
                    reviewType: slot,
                    ...(programme ? { programme } : {})
                },
                headers: {
                    Authorization: `Bearer ${token}`,
                    ...(programme ? { 'x-selected-programme': programme } : {})
                },
                responseType: 'blob'
            });

            // Extract filename from Content-Disposition or construct a clean fallback
            const disposition = res.headers['content-disposition'] || '';
            const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
            const fallbackName = `${activePanelName.replace(/\s+/g, '_')}_${formatSlotTitle(slot).replace(/\s+/g, '_')}_${kind === 'attendance' ? 'Attendance' : 'Marks'}.xlsx`;
            const filename = match ? match[1].replace(/['"]/g, '') : fallbackName;

            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error(`Error downloading ${kind} for ${slot}:`, err);
            // Attempt to read error JSON if responseType was blob
            let message = `Failed to download ${kind} sheet.`;
            if (err.response?.data instanceof Blob) {
                try {
                    const text = await err.response.data.text();
                    const parsed = JSON.parse(text);
                    if (parsed.message) message = parsed.message;
                } catch {}
            } else if (err.response?.data?.message) {
                message = err.response.data.message;
            }
            toast.error(message);
        } finally {
            setDownloadingKey(null);
        }
    };

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                    Downloads
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                    Export attendance sheets and 3-sheet mark workbooks for <strong className="text-slate-200">{activePanelName}</strong>{programme ? ` (${programme})` : ''}.
                </p>
            </div>

            {loading ? (
                <div className="p-10 rounded-2xl bg-[#111b2e] border border-[#1e2d48] flex items-center justify-center gap-3 text-slate-300 text-sm">
                    <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <span>Loading configured reviews &amp; viva...</span>
                </div>
            ) : slotTypes.length === 0 ? (
                <div className="p-10 rounded-2xl bg-[#111b2e] border border-dashed border-[#243554] text-center text-slate-400 text-sm">
                    No reviews or viva stages configured for this programme.
                </div>
            ) : (
                <div className="space-y-3.5">
                    {slotTypes.map((slot) => {
                        const title = formatSlotTitle(slot);
                        const isViva = slot === 'viva';
                        const isReview0 = slot === 'review0';
                        const attLoading = downloadingKey === `${slot}-attendance`;
                        const marksLoading = downloadingKey === `${slot}-marks`;

                        return (
                            <div
                                key={slot}
                                className="p-5 sm:p-6 rounded-2xl bg-[#111b2e] border border-[#243554] hover:border-blue-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                            >
                                <div>
                                    <h2 className="text-lg font-bold text-slate-100 tracking-tight">
                                        {title}
                                    </h2>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        Panel: <span className="text-slate-300 font-medium">{activePanelName}</span>
                                        <span className="mx-2 text-slate-600">|</span>
                                        Type: <span className="text-slate-300 font-medium">{isViva ? 'Viva' : 'Review'}</span>
                                    </p>
                                </div>

                                <div className="flex items-center gap-2.5 self-start sm:self-center">
                                    <button
                                        type="button"
                                        disabled={!!downloadingKey}
                                        onClick={() => handleDownload(slot, 'attendance')}
                                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-blue-200 bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 transition active:scale-95 disabled:opacity-50"
                                    >
                                        {attLoading ? (
                                            <div className="w-3.5 h-3.5 border-2 border-blue-300 border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3" />
                                            </svg>
                                        )}
                                        <span>Attendance</span>
                                    </button>

                                    {!isReview0 && (
                                        <button
                                            type="button"
                                            disabled={!!downloadingKey}
                                            onClick={() => handleDownload(slot, 'marks')}
                                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-emerald-200 bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 transition active:scale-95 disabled:opacity-50"
                                        >
                                            {marksLoading ? (
                                                <div className="w-3.5 h-3.5 border-2 border-emerald-300 border-t-transparent rounded-full animate-spin" />
                                            ) : (
                                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3" />
                                                </svg>
                                            )}
                                            <span>Marks</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default CoordinatorDownloads;
