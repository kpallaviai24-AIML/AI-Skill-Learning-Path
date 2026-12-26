import React, { useEffect, useMemo, useState } from 'react';
import { Database, Download, Search, Info } from 'lucide-react';
import { api } from '../api';
import type { DatasetDescriptor } from '../types';

export const DatasetExplorerPage: React.FC = () => {
  const [datasets, setDatasets] = useState<DatasetDescriptor[]>([]);
  const [activeId, setActiveId] = useState<string>('skills');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getDatasets()
      .then((res) => {
        setDatasets(res.datasets);
        if (res.datasets.length > 0) setActiveId(res.datasets[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load datasets.'))
      .finally(() => setLoading(false));
  }, []);

  const active = useMemo(
    () => datasets.find((d) => d.id === activeId) || datasets[0] || null,
    [datasets, activeId],
  );

  const filteredRecords = useMemo(() => {
    if (!active) return [];
    const q = search.trim().toLowerCase();
    if (!q) return active.records;
    return active.records.filter((rec) => JSON.stringify(rec).toLowerCase().includes(q));
  }, [active, search]);

  const handleDownloadJson = () => {
    if (!active) return;
    const blob = new Blob([JSON.stringify(filteredRecords, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.id}_dataset_export.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    if (!active || filteredRecords.length === 0) return;
    const keys = Object.keys(filteredRecords[0]);
    const escape = (val: unknown) => {
      const str = typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const lines = [
      keys.join(','),
      ...filteredRecords.map((row) => keys.map((k) => escape(row[k])).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.id}_dataset_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
          <Database className="w-3.5 h-3.5" />
          <span>Curated JSON Data Store Explorer</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Dataset Explorer &amp; Schema Transparency</h1>
        <p className="text-sm text-slate-600">
          Inspect exact record counts, column schemas, preprocessing notes, and sanitized records backing Member 1, Member 2, and Member 3. Quiz answer keys and password hashes are excluded.
        </p>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-xs text-slate-500">
          Loading dataset catalog…
        </div>
      ) : (
        <>
          {/* Dataset Selector Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => {
                  setActiveId(ds.id);
                  setSearch('');
                }}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  ds.id === active?.id
                    ? 'bg-blue-50 border-blue-400 text-slate-900'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900 truncate">{ds.name}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-blue-700 mt-1">
                  {ds.recordCount}
                </p>
                <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                  {ds.filename}
                </p>
              </button>
            ))}
          </div>

          {active && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-slate-900">{active.name}</h2>
                  <p className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">Source:</span> {active.source} ·{' '}
                    <span className="font-medium text-slate-800">Status:</span>{' '}
                    {active.processingStatus}
                  </p>
                  <p className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">Used In:</span> {active.usedIn}
                  </p>
                  <div className="flex items-start gap-2 pt-1 text-xs text-slate-600">
                    <Info className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                    <span>{active.qualityNote}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-100">
                <p className="text-xs text-slate-500 font-mono">
                  Columns: {active.columns.join(', ')}
                </p>
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter dataset rows…"
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {filteredRecords.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No records match your search filter.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-[28rem] border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                      <tr>
                        {Object.keys(filteredRecords[0]).map((col) => (
                          <th key={col} className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRecords.map((row, idx) => (
                        <tr key={String(row.id || idx)} className="hover:bg-slate-50/70">
                          {Object.keys(filteredRecords[0]).map((col) => {
                            const val = row[col];
                            const formatted = Array.isArray(val)
                              ? val.join(', ')
                              : typeof val === 'object' && val !== null
                                ? JSON.stringify(val)
                                : val === null || val === undefined
                                  ? 'null'
                                  : String(val);
                            return (
                              <td
                                key={col}
                                className="py-2.5 px-3 text-slate-700 align-top max-w-xs break-words"
                              >
                                {formatted}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};
