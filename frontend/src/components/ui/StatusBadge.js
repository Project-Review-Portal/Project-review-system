import React from 'react';

export const StatusBadge = ({ type = "default", label, icon: Icon, children }) => {
  const styles = {
    success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    error: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    warning: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    info: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    neutral: "bg-slate-700/40 text-slate-300 border-slate-600/50",
    indigo: "bg-blue-600/20 text-blue-300 border-blue-500/35"
  };

  const dots = {
    success: "bg-emerald-400",
    error: "bg-rose-400",
    warning: "bg-blue-400",
    info: "bg-sky-400",
    neutral: "bg-slate-400",
    indigo: "bg-blue-400"
  };

  const selectedStyle = styles[type] || styles.neutral;
  const selectedDot = dots[type] || dots.neutral;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide border backdrop-blur-md transition-all ${selectedStyle}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${selectedDot}`} />
      {Icon && <Icon className="w-3.5 h-3.5" />}
      <span>{label || children}</span>
    </span>
  );
};

export default StatusBadge;
