const STATUS_STYLES = {
  Requested: 'bg-amber-100 text-amber-800 border-amber-200',
  Accepted: 'bg-sky-100 text-sky-800 border-sky-200',
  'On the way': 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'In Progress': 'bg-purple-100 text-purple-800 border-purple-200',
  Completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-rose-100 text-rose-800 border-rose-200'
};

export function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {status}
    </span>
  );
}
