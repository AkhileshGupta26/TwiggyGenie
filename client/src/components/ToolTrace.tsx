import { useState } from 'react';
import { ChevronDown, ChevronRight, CheckCircle2, ShieldAlert, AlertTriangle, Wrench } from 'lucide-react';
import type { ToolTraceEntry } from '../types';

interface ToolTraceProps {
  traces: ToolTraceEntry[];
}

export function ToolTrace({ traces }: ToolTraceProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!traces || traces.length === 0) return null;

  return (
    <div className="mb-2 space-y-1.5">
      {traces.map((t) => {
        const isOpen = openId === t.id;
        return (
          <div
            key={t.id}
            className={`rounded-xl border text-xs overflow-hidden transition ${
              t.guardrail_blocked
                ? 'bg-red-50/70 border-red-200'
                : t.ok
                ? 'bg-stone-50/90 border-stone-200/80'
                : 'bg-amber-50/70 border-amber-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setOpenId(isOpen ? null : t.id)}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-black/[0.02] cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                {t.guardrail_blocked ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
                ) : t.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                )}
                <Wrench className="w-3 h-3 text-stone-400 shrink-0" />
                <span className="font-mono font-semibold text-stone-800 shrink-0">{t.tool}</span>
                <span className="text-stone-500 truncate">{t.result_summary}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {t.guardrail_blocked && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                    GUARDRAIL
                  </span>
                )}
                <span className="font-mono text-[10px] text-stone-400">{t.duration_ms}ms</span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="px-3 pb-2.5 pt-1 border-t border-stone-200/60 bg-white/60 space-y-1.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">Arguments</div>
                  <pre className="font-mono text-[10px] text-stone-700 bg-stone-100/80 rounded-lg p-2 overflow-x-auto">
                    {JSON.stringify(t.args, null, 2)}
                  </pre>
                </div>
                {t.preview_data !== undefined && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">Result Payload</div>
                    <pre className="font-mono text-[10px] text-stone-600 bg-stone-100/80 rounded-lg p-2 max-h-40 overflow-auto">
                      {JSON.stringify(t.preview_data, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
