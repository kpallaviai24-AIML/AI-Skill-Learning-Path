import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import type { CertificateRecord } from '../types';

interface CertificateVerifyPageProps {
  code: string;
}

export function CertificateVerifyPage({ code }: CertificateVerifyPageProps) {
  const [loading, setLoading] = useState(true);
  const [cert, setCert] = useState<CertificateRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .verifyCertificate(code)
      .then((res) => setCert(res.certificate))
      .catch((err) => setError(err instanceof Error ? err.message : 'Certificate not found.'))
      .finally(() => setLoading(false));
  }, [code]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display font-bold text-lg">Certificate Verification</h1>
            <p className="text-xs font-mono text-slate-500">Code: {code}</p>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Verifying certificate...</p>
        ) : cert ? (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              Valid Certificate Record
            </div>
            <dl className="space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Awarded To</dt>
                <dd className="font-semibold">{cert.learnerName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Course Completed</dt>
                <dd className="font-semibold">{cert.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Issued By</dt>
                <dd>{cert.issuer}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Completion Date</dt>
                <dd>{new Date(cert.completedAt).toLocaleDateString()}</dd>
              </div>
              {cert.skillsCovered.length > 0 && (
                <div>
                  <dt className="text-xs text-slate-500">Skills Verified</dt>
                  <dd className="flex flex-wrap gap-1.5 mt-1">
                    {cert.skillsCovered.map((sk) => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 text-xs rounded-full bg-slate-100 dark:bg-slate-800"
                      >
                        {sk}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>{error || 'No valid certificate matches this code.'}</span>
          </div>
        )}

        <a
          href="/"
          className="block text-center text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline pt-2"
        >
          Return to SkillPath AI
        </a>
      </div>
    </div>
  );
}
