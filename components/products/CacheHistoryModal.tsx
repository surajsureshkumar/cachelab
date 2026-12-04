"use client";

import { useState } from "react";

export type LogEntry = { ts: number; hit: boolean };

type Props = {
  productName: string;
  productId: string;
  log: readonly LogEntry[];
  calls: number;
  fetches: number;
};

// `log` holds only the most recent calls (capped server-side); `calls` is the
// uncapped total. The chart and table cover the log window only.
function HitRateChart({ log, calls }: Readonly<{ log: readonly LogEntry[]; calls: number }>) {
  if (log.length === 0) {
    return (
      <div className="flex items-center justify-center h-24 rounded-lg bg-gray-50 border border-gray-100 text-xs text-gray-400">
        No calls recorded yet. Navigate to this page to generate data.
      </div>
    );
  }

  const W = 480;
  const H = 80;
  const PAD = { top: 8, right: 8, bottom: 20, left: 32 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  // Cumulative hit rate at each index (0–1)
  const rates = log.map((_, i) => {
    const hits = log.slice(0, i + 1).filter((e) => e.hit).length;
    return hits / (i + 1);
  });

  const xOf = (i: number) =>
    log.length === 1 ? chartW / 2 : (i / (log.length - 1)) * chartW;
  const yOf = (r: number) => chartH - r * chartH;

  const linePath = rates
    .map((r, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(r).toFixed(1)}`)
    .join(" ");

  const areaPath =
    linePath +
    ` L ${xOf(log.length - 1).toFixed(1)} ${chartH} L ${xOf(0).toFixed(1)} ${chartH} Z`;

  const lastRate = rates[rates.length - 1] ?? 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          Cumulative hit rate over time{calls > log.length ? ` (last ${log.length} calls)` : ""}
        </span>
        <span className={`font-semibold ${lastRate >= 0.5 ? "text-green-600" : "text-red-600"}`}>
          {Math.round(lastRate * 100)}% current
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-lg bg-gray-50 border border-gray-100"
        preserveAspectRatio="none"
      >
        <g transform={`translate(${PAD.left},${PAD.top})`}>
          {/* Grid lines at 0%, 50%, 100% */}
          {[0, 0.5, 1].map((r) => (
            <g key={r}>
              <line
                x1={0} y1={yOf(r)} x2={chartW} y2={yOf(r)}
                stroke="#e5e7eb" strokeWidth={0.5}
              />
              <text x={-4} y={yOf(r) + 3} textAnchor="end" fontSize={7} fill="#9ca3af">
                {Math.round(r * 100)}%
              </text>
            </g>
          ))}

          {/* Area fill */}
          <path d={areaPath} fill="#6366f1" fillOpacity={0.08} />

          {/* Hit rate line */}
          <path d={linePath} fill="none" stroke="#6366f1" strokeWidth={1.5} strokeLinejoin="round" />

          {/* Individual call dots */}
          {log.map((entry, i) => (
            <circle
              key={i}
              cx={xOf(i)}
              cy={chartH + 12}
              r={3}
              fill={entry.hit ? "#16a34a" : "#dc2626"}
              opacity={0.8}
            />
          ))}
        </g>
      </svg>

      <div className="flex items-center gap-3 text-xs text-gray-400">
        <span className="flex items-center gap-1">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-green-600" /> hit
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-600" /> miss
        </span>
        <span className="ml-auto">
          {calls > log.length ? `last ${log.length} of ${calls} calls` : `${log.length} total calls logged`}
        </span>
      </div>
    </div>
  );
}

function LogTable({ log, calls }: Readonly<{ log: readonly LogEntry[]; calls: number }>) {
  const recent = [...log].reverse().slice(0, 20);
  if (recent.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-gray-100">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-100">
            <th className="px-3 py-2 text-left font-medium text-gray-500">#</th>
            <th className="px-3 py-2 text-left font-medium text-gray-500">Time</th>
            <th className="px-3 py-2 text-left font-medium text-gray-500">Result</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {recent.map((entry, i) => (
            <tr key={i} className="bg-white">
              <td className="px-3 py-1.5 text-gray-400">{calls - i}</td>
              <td className="px-3 py-1.5 text-gray-500 font-mono">
                {new Date(entry.ts).toLocaleTimeString()}
              </td>
              <td className="px-3 py-1.5">
                {entry.hit ? (
                  <span className="rounded-full bg-green-100 text-green-700 px-2 py-0.5 font-medium">
                    hit
                  </span>
                ) : (
                  <span className="rounded-full bg-red-100 text-red-700 px-2 py-0.5 font-medium">
                    miss
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {log.length > 20 && (
        <p className="px-3 py-2 text-xs text-gray-400 bg-gray-50 border-t border-gray-100">
          Showing last 20 of {calls} calls
        </p>
      )}
    </div>
  );
}

export function CacheHistoryModal({ productName, log, calls, fetches }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const hits = calls - fetches;
  const hitRate = calls > 0 ? Math.round((hits / calls) * 100) : 0;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-xs text-indigo-500 hover:text-indigo-700 underline underline-offset-2 transition-colors"
      >
        View history ({calls})
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <p className="font-semibold text-gray-900">{productName}</p>
                <p className="text-xs text-gray-400 mt-0.5">Live data cache history</p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors text-lg leading-none"
              >
                ✕
              </button>
            </div>

            <div className="px-5 py-4 flex flex-col gap-4 max-h-[70vh] overflow-y-auto">
              {/* Summary stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-gray-50 px-3 py-2 text-center">
                  <p className="text-lg font-bold text-gray-800">{calls}</p>
                  <p className="text-xs text-gray-400">total calls</p>
                </div>
                <div className="rounded-lg bg-red-50 px-3 py-2 text-center">
                  <p className="text-lg font-bold text-red-700">{fetches}</p>
                  <p className="text-xs text-red-400">fetched (miss)</p>
                </div>
                <div className={`rounded-lg px-3 py-2 text-center ${hits > 0 ? "bg-green-50" : "bg-gray-50"}`}>
                  <p className={`text-lg font-bold ${hits > 0 ? "text-green-700" : "text-gray-400"}`}>
                    {hits} <span className="text-sm font-normal">({hitRate}%)</span>
                  </p>
                  <p className={`text-xs ${hits > 0 ? "text-green-400" : "text-gray-400"}`}>cache hits</p>
                </div>
              </div>

              {/* Chart */}
              <HitRateChart log={log} calls={calls} />

              {/* Log table */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  Call Log (most recent first)
                </p>
                <LogTable log={log} calls={calls} />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
