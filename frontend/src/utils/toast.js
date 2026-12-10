import React, { useState, useEffect } from 'react';

const listeners = new Set();
let toasts = [];

const emit = () => {
    listeners.forEach(listener => listener([...toasts]));
};

export const toast = {
    show: (text, type = 'success', duration = 4000) => {
        if (!text) return;
        const alreadyVisible = toasts.some(t => t.text === text && t.type === type && !t.isFadingOut);
        if (alreadyVisible) return;

        const id = Date.now() + Math.random();
        toasts = [...toasts, { id, text, type, isFadingOut: false }];
        emit();

        // Only auto-dismiss when duration is a positive number (0 / null / false = manual close only)
        if (typeof duration === 'number' && duration > 0 && Number.isFinite(duration)) {
            setTimeout(() => {
                toasts = toasts.map(t => t.id === id ? { ...t, isFadingOut: true } : t);
                emit();
            }, Math.max(0, duration - 300));

            setTimeout(() => {
                toasts = toasts.filter(t => t.id !== id);
                emit();
            }, duration);
        }
    },
    success: (text, duration) => toast.show(text, 'success', duration),
    error: (text, duration) => toast.show(text, 'error', duration),
    info: (text, duration) => toast.show(text, 'info', duration),
    dismiss: (id) => {
        // Trigger fade out, then remove after 250ms
        toasts = toasts.map(t => t.id === id ? { ...t, isFadingOut: true } : t);
        emit();
        setTimeout(() => {
            toasts = toasts.filter(t => t.id !== id);
            emit();
        }, 250);
    }
};

export const useToasts = () => {
    const [state, setState] = useState(toasts);
    useEffect(() => {
        listeners.add(setState);
        return () => listeners.delete(setState);
    }, []);
    return state;
};

export const ToastContainer = () => {
    const currentToasts = useToasts();
    
    return (
        <div className="fixed top-6 right-6 z-[9999] max-w-sm w-full flex flex-col gap-3 pointer-events-none">
            {currentToasts.map((t) => {
                const isSuccess = t.type === 'success';
                const isError = t.type === 'error';
                const isInfo = t.type === 'info';
                
                let bgClass = 'bg-[#111b2e] border-[#26354d] text-slate-100';
                let icon = null;
                
                if (isSuccess) {
                    bgClass = 'bg-[#0f2424] border-emerald-500/40 text-emerald-200';
                    icon = (
                        <svg className="w-5 h-5 text-emerald-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    );
                } else if (isError) {
                    bgClass = 'bg-[#26131c] border-rose-500/40 text-rose-200';
                    icon = (
                        <svg className="w-5 h-5 text-rose-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    );
                } else if (isInfo) {
                    bgClass = 'bg-[#111e38] border-blue-500/40 text-blue-200';
                    icon = (
                        <svg className="w-5 h-5 text-blue-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    );
                }
                
                return (
                    <div 
                        key={t.id} 
                        className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-2xl transition-all duration-300 transform translate-y-0 scale-100 ${
                            t.isFadingOut ? 'animate-fade-out' : 'animate-slide-in'
                        } ${bgClass}`}
                    >
                        <div className="mt-0.5">{icon}</div>
                        <span className="font-semibold text-xs sm:text-sm flex-1 whitespace-pre-line max-h-60 overflow-y-auto leading-relaxed">{t.text}</span>
                        <button 
                            onClick={() => toast.dismiss(t.id)} 
                            title="Close"
                            className="text-slate-400 hover:text-slate-200 transition-colors ml-auto p-1 flex-shrink-0"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                );
            })}
        </div>
    );
};
