import { CheckCircle2, Lock } from 'lucide-react';
import { StatusBadge } from './StatusBadge.jsx';

export function StatusTimeline({ history = [] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-slate-800">Immutable Status History</h4>
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
          <Lock className="w-3 h-3" /> Append-only audit log
        </span>
      </div>
      <ol className="relative border-l border-emerald-200 ml-2.5 space-y-4">
        {history.map((item, idx) => (
          <li key={item._id || idx} className="ml-5">
            <span className="absolute -left-2.5 flex items-center justify-center w-5 h-5 bg-emerald-100 rounded-full ring-4 ring-white">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={item.status} />
              <span className="text-xs text-slate-500">by {item.changedByRole}</span>
              <span className="text-xs text-slate-400">
                {new Date(item.timestamp).toLocaleString()}
              </span>
            </div>
            {item.note && <p className="text-xs text-slate-600 mt-1">{item.note}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
