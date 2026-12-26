import React, { useEffect, useMemo, useState } from 'react';
import { Download, Folder, Plus, Save, Search, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { LearnerNote } from '../types';

interface NotesPageProps {
  onNotify: (msg: string) => void;
}

export function NotesPage({ onNotify }: NotesPageProps) {
  const [notes, setNotes] = useState<LearnerNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [activeId, setActiveId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState('General');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMyNotes();
      setNotes(res.notes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const folders = useMemo(
    () => ['all', ...Array.from(new Set(notes.map((n) => n.folder || 'General'))).sort()],
    [notes],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (folderFilter !== 'all' && n.folder !== folderFilter) return false;
      if (q && !n.title.toLowerCase().includes(q) && !n.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [notes, folderFilter, search]);

  const startNew = () => {
    setActiveId(null);
    setTitle('');
    setFolder('General');
    setContent('');
  };

  const selectNote = (note: LearnerNote) => {
    setActiveId(note.id);
    setTitle(note.title);
    setFolder(note.folder);
    setContent(note.content);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.saveMyNote({
        id: activeId || undefined,
        title: title.trim() || 'Untitled note',
        folder: folder.trim() || 'General',
        content,
      });
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === res.note.id);
        return exists
          ? prev.map((n) => (n.id === res.note.id ? res.note : n))
          : [res.note, ...prev];
      });
      setActiveId(res.note.id);
      onNotify('Note saved privately.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteMyNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (activeId === id) startNew();
      onNotify('Note deleted.');
    } catch {
      onNotify('Unable to delete note.');
    }
  };

  const exportNotes = (format: 'md' | 'json') => {
    const contentOut =
      format === 'json'
        ? JSON.stringify(notes, null, 2)
        : notes
            .map((n) => `# ${n.title}\n_Folder: ${n.folder} · Updated: ${new Date(n.updatedAt).toLocaleString()}_\n\n${n.content}\n`)
            .join('\n---\n\n');
    const blob = new Blob([contentOut], { type: format === 'json' ? 'application/json' : 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `skillpath-notes.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl">My Notes</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Private study notes organized by folder. Only you can view or edit your notes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportNotes('md')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Markdown
          </button>
          <button
            type="button"
            onClick={() => exportNotes('json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Note
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {folders.map((f) => (
              <option key={f} value={f}>
                {f === 'all' ? 'All Folders' : f}
              </option>
            ))}
          </select>

          <div className="space-y-2 max-h-[480px] overflow-y-auto">
            {loading ? (
              <p className="text-xs text-slate-500 p-2">Loading...</p>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-slate-500 p-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                No notes yet.
              </p>
            ) : (
              filtered.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => selectNote(n)}
                  className={`w-full text-left p-3.5 rounded-xl border cursor-pointer space-y-1 ${
                    activeId === n.id
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <p className="font-semibold text-sm truncate">{n.title}</p>
                  <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Folder className="w-3 h-3" /> {n.folder}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {n.content}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title"
              className="sm:col-span-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              placeholder="Folder"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <textarea
            rows={12}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your notes in plain text or Markdown..."
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
          />
          <div className="flex items-center justify-between gap-3">
            {activeId ? (
              <button
                type="button"
                onClick={() => handleDelete(activeId)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
