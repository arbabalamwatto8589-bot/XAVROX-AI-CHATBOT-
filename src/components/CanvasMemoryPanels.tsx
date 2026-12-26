import { useState } from 'react';
import {
  Brain,
  Check,
  Download,
  Layers,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { CanvasDoc } from '../types/chat';

interface CanvasPanelProps {
  docs: CanvasDoc[];
  onCreateDoc: (title: string) => CanvasDoc;
  onUpdateDoc: (id: string, patch: Partial<Pick<CanvasDoc, 'title' | 'content'>>) => void;
  onDeleteDoc: (id: string) => void;
}

export function CanvasPanel({
  docs,
  onCreateDoc,
  onUpdateDoc,
  onDeleteDoc,
}: CanvasPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [activeDocId, setActiveDocId] = useState<string | null>(docs[0]?.id ?? null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [newTitle, setNewTitle] = useState('');

  const activeDoc = docs.find((d) => d.id === activeDocId) ?? null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim() || `Canvas Note ${docs.length + 1}`;
    const created = onCreateDoc(title);
    setActiveDocId(created.id);
    setNewTitle('');
  };

  const handleDownload = (doc: CanvasDoc) => {
    const slug =
      doc.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'canvas-note';
    const blob = new Blob([doc.content || ''], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-neutral-200 bg-neutral-50/90">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-neutral-800"
      >
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#008982]" />
          <span className="font-semibold text-[#006B65]">
            Canvas Notes ({docs.length})
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#008982]">
          {expanded ? 'Hide' : 'Open'}
        </span>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-neutral-200 p-3.5 text-xs">
          <form onSubmit={handleCreate} className="flex gap-1.5">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New Canvas note title..."
              className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#008982] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#008982] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#006B65]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create</span>
            </button>
          </form>

          {docs.length === 0 ? (
            <p className="text-neutral-400">No Canvas notes yet. Create one above.</p>
          ) : (
            <div className="space-y-1.5">
              {docs.map((doc) => {
                const isSelected = doc.id === activeDoc?.id;
                const isRenaming = renamingId === doc.id;
                return (
                  <div
                    key={doc.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 ${
                      isSelected
                        ? 'border-[#008982]/50 bg-[#008982]/10'
                        : 'border-neutral-200 bg-white'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="min-w-0 flex-1 rounded-lg border border-[#008982] bg-white px-2 py-0.5 text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameDraft.trim()) {
                              onUpdateDoc(doc.id, { title: renameDraft.trim() });
                            }
                            setRenamingId(null);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#008982] text-white"
                          aria-label="Save rename"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
                          aria-label="Cancel rename"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveDocId(doc.id)}
                        className="min-w-0 flex-1 truncate text-left font-medium text-neutral-900"
                      >
                        {doc.title}
                      </button>
                    )}

                    {!isRenaming && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(doc.id);
                            setRenameDraft(doc.title);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                          aria-label="Rename note"
                          title="Rename"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                          aria-label="Download note"
                          title="Download"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDoc(doc.id);
                            if (activeDocId === doc.id) {
                              setActiveDocId(null);
                            }
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Delete note"
                          title="Delete"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeDoc && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-neutral-800">{activeDoc.title}</span>
                <span className="text-[10px] text-neutral-400">
                  Auto-saved in browser
                </span>
              </div>
              <textarea
                rows={5}
                value={activeDoc.content}
                onChange={(e) => onUpdateDoc(activeDoc.id, { content: e.target.value })}
                placeholder="Write, edit, or draft code here..."
                className="w-full resize-y rounded-xl border border-neutral-200 bg-white p-2.5 text-xs leading-relaxed text-neutral-900 focus:border-[#008982] focus:outline-none"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface MemoryPanelProps {
  memories: string[];
  onAddMemory: (fact: string) => void;
  onUpdateMemory: (index: number, nextValue: string) => void;
  onDeleteMemory: (index: number) => void;
}

export function MemoryPanel({
  memories,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
}: MemoryPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [newFact, setNewFact] = useState('');
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');

  return (
    <div className="mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-neutral-200 bg-neutral-50/90">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-neutral-800"
      >
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-[#008982]" />
          <span className="font-semibold text-[#006B65]">
            Saved Memory ({memories.length})
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#008982]">
          {expanded ? 'Hide' : 'Open'}
        </span>
      </button>

      {expanded && (
        <div className="space-y-2.5 border-t border-neutral-200 p-3.5 text-xs">
          <p className="text-[11px] text-neutral-500">
            These facts are remembered in every Chat and Assistant reply.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newFact.trim()) return;
              onAddMemory(newFact.trim());
              setNewFact('');
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              placeholder="Write a fact to remember..."
              className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#008982] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#008982] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#006B65]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </form>

          {memories.length === 0 ? (
            <p className="text-neutral-400">Memory is empty.</p>
          ) : (
            <ul className="space-y-1.5">
              {memories.map((fact, idx) => {
                const isEditing = editingIdx === idx;
                return (
                  <li
                    key={`${idx}-${fact.slice(0, 12)}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5"
                  >
                    {isEditing ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1">
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          autoFocus
                          className="min-w-0 flex-1 rounded-lg border border-[#008982] px-2 py-0.5 text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editDraft.trim()) {
                              onUpdateMemory(idx, editDraft.trim());
                            }
                            setEditingIdx(null);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#008982] text-white"
                          aria-label="Save memory edit"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIdx(null)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
                          aria-label="Cancel edit"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 text-neutral-800">{fact}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIdx(idx);
                              setEditDraft(fact);
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                            aria-label="Rename memory"
                            title="Rename"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMemory(idx)}
                            className="flex h-6 w-6 items-center justify-center rounded-lg text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Delete memory"
                            title="Delete"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
