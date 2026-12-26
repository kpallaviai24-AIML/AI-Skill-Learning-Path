import React, { useState } from 'react';
import { Play, Plus } from 'lucide-react';
import { api } from '../api';
import type { ExtractionMatch, LearnerProfile } from '../types';

interface NlpExtractorPageProps {
  learner: LearnerProfile;
  onLearnerUpdated: (updated: LearnerProfile) => void;
}

const SAMPLE_TEXTS = [
  {
    label: 'Rotating Equipment Technician JD',
    text: 'Seeking a Plant Rotating Equipment Technician to perform LOTO energy isolation before centrifugal pump nameplate reading and equipment identification. Must understand impeller and volute casing mechanics, mechanical seals and bearings, detect cavitation noise and abnormal vibration recognition, execute root cause analysis for troubleshooting, and complete preventive maintenance and pump overhaul.',
  },
  {
    label: 'Predictive Maintenance Engineer JD',
    text: 'Industrial Reliability Engineer responsible for SCADA sensor data acquisition, time-series FFT analysis on rotating machinery waveforms, unsupervised anomaly detection modeling using Isolation Forest, and Remaining Useful Life (RUL) forecasting to prevent centrifugal pump failures.',
  },
];

export const NlpExtractorPage: React.FC<NlpExtractorPageProps> = ({
  learner,
  onLearnerUpdated,
}) => {
  const [text, setText] = useState(SAMPLE_TEXTS[0].text);
  const [matches, setMatches] = useState<ExtractionMatch[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  const handleExtract = async () => {
    setLoading(true);
    setError(null);
    setAddedFeedback(null);
    try {
      const res = await api.extractSkills(text);
      setMatches(res.matches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setLoading(false);
    }
  };

  const addSkillsToLearner = async (skillIds: string[]) => {
    const existingMap = new Map(learner.skills.map((s) => [s.skillId, s.selfAssessedLevel]));
    for (const id of skillIds) {
      if (!existingMap.has(id)) {
        existingMap.set(id, 2);
      }
    }
    const updatedSkills = Array.from(existingMap.entries()).map(([skillId, selfAssessedLevel]) => ({
      skillId,
      selfAssessedLevel,
    }));
    const res = await api.updateLearner(learner.id, { skills: updatedSkills });
    onLearnerUpdated(res.learner);
    setAddedFeedback(
      `Added ${skillIds.length} extracted skill(s) to ${learner.name}'s profile at Elementary (2/5) baseline.`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">NLP Skill Extraction</h1>
            <p className="text-sm text-slate-600 mt-1">
              Paste a job description, maintenance work order, or equipment specification to extract matching knowledge-base skills.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_TEXTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setText(sample.text)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Load: {sample.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste job description or equipment maintenance text here…"
          className="w-full p-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
        />

        <div className="flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {text.length} characters
          </span>
          <button
            type="button"
            onClick={handleExtract}
            disabled={loading || text.trim().length < 3}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {loading ? 'Extracting…' : 'Extract Skills'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-900">
          {error}
        </div>
      )}

      {addedFeedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-900">
          {addedFeedback}
        </div>
      )}

      {matches !== null && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Extracted Skills ({matches.length})
              </h2>
              <p className="text-xs text-slate-500">
                Ranked by confidence across exact names, aliases, and domain token overlap.
              </p>
            </div>
            {matches.length > 0 && (
              <button
                type="button"
                onClick={() => addSkillsToLearner(matches.map((m) => m.skillId))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer self-start"
              >
                <Plus className="w-3.5 h-3.5" />
                Add All to {learner.name}&apos;s Profile
              </button>
            )}
          </div>

          {matches.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Skill</th>
                    <th className="py-2.5 px-4 font-medium">Matched Phrase</th>
                    <th className="py-2.5 px-4 font-medium">Match Type</th>
                    <th className="py-2.5 px-4 font-medium">Source Dataset</th>
                    <th className="py-2.5 pl-4 font-medium text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {matches.map((m) => (
                    <tr key={m.skillId}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{m.skillName}</p>
                        <p className="text-xs text-slate-500">{m.category}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-800">
                        &ldquo;{m.matchedPhrase}&rdquo;
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 capitalize">
                        {m.matchType.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{m.sourceDataset}</td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums font-medium text-slate-900">
                        {Math.round(m.confidence * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-4">
              No matching skills detected in the submitted text. Try pasting technical equipment or maintenance responsibilities.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
