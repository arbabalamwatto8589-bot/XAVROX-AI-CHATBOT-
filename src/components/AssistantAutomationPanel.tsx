import { useState } from 'react';
import {
  Bell,
  Brain,
  Check,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  AssistantReminder,
  AssistantTodo,
  AutomationRule,
} from '../types/chat';

interface DueRemindersBannerProps {
  reminders: AssistantReminder[];
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
}

export function DueRemindersBanner({
  reminders,
  onDismiss,
  onDismissAll,
}: DueRemindersBannerProps) {
  if (reminders.length === 0) return null;
  return (
    <div
      role="alert"
      className="mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-3 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
          <Bell className="h-4 w-4 text-amber-600" />
          <span>Reminders ({reminders.length})</span>
        </div>
        <button
          type="button"
          onClick={onDismissAll}
          className="text-[11px] font-medium text-amber-800 hover:underline"
        >
          Dismiss all
        </button>
      </div>
      <ul className="mt-2 space-y-1.5">
        {reminders.map((rem) => (
          <li
            key={rem.id}
            className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-1.5 text-xs text-amber-950"
          >
            <span className="min-w-0 flex-1">{rem.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(rem.id)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100"
              aria-label="Dismiss reminder"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface AssistantStripProps {
  todos: AssistantTodo[];
  reminders: AssistantReminder[];
  memories: string[];
  onAddTodo: (text: string) => void;
  onToggleTodo: (id: string) => void;
  onDeleteTodo: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onAddMemory: (fact: string) => void;
  onDeleteMemory: (index: number) => void;
}

export function AssistantStrip({
  todos,
  reminders,
  memories,
  onAddTodo,
  onToggleTodo,
  onDeleteTodo,
  onDeleteReminder,
  onAddMemory,
  onDeleteMemory,
}: AssistantStripProps) {
  const [expanded, setExpanded] = useState(false);
  const [newTodo, setNewTodo] = useState('');
  const [newMemory, setNewMemory] = useState('');

  const activeReminders = reminders.filter((r) => !r.dismissed);

  return (
    <div className="mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-neutral-200 bg-neutral-50/90">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-neutral-800"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#006B65]">Today&apos;s list</span>
          <span className="text-neutral-500">
            To-do: {todos.filter((t) => !t.done).length}
          </span>
          <span className="text-neutral-500">
            Reminders: {activeReminders.length}
          </span>
          <span className="text-neutral-500">
            Memory: {memories.length}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#008982]">
          {expanded ? 'Close' : 'Open'}
        </span>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-neutral-200 p-3.5 text-xs">
          {/* To-do list */}
          <div>
            <p className="mb-1.5 font-semibold text-neutral-900">To-do List</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTodo.trim()) return;
                onAddTodo(newTodo.trim());
                setNewTodo('');
              }}
              className="mb-2 flex gap-1.5"
            >
              <input
                type="text"
                value={newTodo}
                onChange={(e) => setNewTodo(e.target.value)}
                placeholder="Add a new task..."
                className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#008982] focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-xl bg-[#008982] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#006B65]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>
            {todos.length === 0 ? (
              <p className="text-neutral-400">No to-do items yet.</p>
            ) : (
              <ul className="space-y-1">
                {todos.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTodo(t.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {t.done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#008982]" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-neutral-400" />
                      )}
                      <span
                        className={`truncate ${
                          t.done ? 'text-neutral-400 line-through' : 'text-neutral-800'
                        }`}
                      >
                        {t.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTodo(t.id)}
                      className="text-neutral-400 hover:text-rose-600"
                      aria-label="Delete to-do"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Reminders */}
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-neutral-900">
              <Bell className="h-3.5 w-3.5 text-amber-600" />
              <span>Reminders</span>
            </p>
            {activeReminders.length === 0 ? (
              <p className="text-neutral-400">No pending reminders.</p>
            ) : (
              <ul className="space-y-1">
                {activeReminders.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-neutral-800">{r.text}</p>
                      <p className="text-[10px] text-neutral-400">
                        {new Date(r.dueAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(r.id)}
                      className="text-neutral-400 hover:text-rose-600"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Memory facts */}
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-neutral-900">
              <Brain className="h-3.5 w-3.5 text-[#008982]" />
              <span>Saved Memory</span>
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newMemory.trim()) return;
                onAddMemory(newMemory.trim());
                setNewMemory('');
              }}
              className="mb-2 flex gap-1.5"
            >
              <input
                type="text"
                value={newMemory}
                onChange={(e) => setNewMemory(e.target.value)}
                placeholder="Write a fact to remember..."
                className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#008982] focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-xl bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#008982]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Save</span>
              </button>
            </form>
            {memories.length === 0 ? (
              <p className="text-neutral-400">Memory is empty.</p>
            ) : (
              <ul className="space-y-1">
                {memories.map((m, idx) => (
                  <li
                    key={`${m}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5"
                  >
                    <span className="min-w-0 flex-1 text-neutral-700">{m}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(idx)}
                      className="text-neutral-400 hover:text-rose-600"
                      aria-label="Delete memory"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface AutomationPanelProps {
  rules: AutomationRule[];
  onCreateRule?: (name: string, instruction: string) => void;
  onRenameRule?: (id: string, name: string) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
}

export function AutomationPanel({
  rules,
  onCreateRule,
  onRenameRule,
  onToggleRule,
  onDeleteRule,
}: AutomationPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [newRuleName, setNewRuleName] = useState('');
  const [newRuleInstruction, setNewRuleInstruction] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  return (
    <div className="mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-neutral-200 bg-neutral-50/90">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-neutral-800"
      >
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-[#008982]" />
          <span className="font-semibold text-[#006B65]">
            Saved Automations ({rules.length})
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#008982]">
          {expanded ? 'Hide' : 'Show'}
        </span>
      </button>

      {expanded && (
        <div className="space-y-2.5 border-t border-neutral-200 p-3.5 text-xs">
          <p className="text-[11px] text-neutral-500">
            These automations apply only to future replies inside this app — they do not control other apps or websites.
          </p>
          {onCreateRule && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newRuleInstruction.trim()) return;
                onCreateRule(
                  newRuleName.trim() || `Rule ${rules.length + 1}`,
                  newRuleInstruction.trim()
                );
                setNewRuleName('');
                setNewRuleInstruction('');
              }}
              className="grid grid-cols-1 gap-1.5 sm:grid-cols-[140px_1fr_auto]"
            >
              <input
                type="text"
                value={newRuleName}
                onChange={(e) => setNewRuleName(e.target.value)}
                placeholder="Rule name..."
                className="rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#008982] focus:outline-none"
              />
              <input
                type="text"
                value={newRuleInstruction}
                onChange={(e) => setNewRuleInstruction(e.target.value)}
                placeholder="Write rule (e.g. add a summary after every reply)"
                className="rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#008982] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#008982] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#006B65]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>
          )}
          {rules.length === 0 ? (
            <p className="text-neutral-400">
              Add a rule above or in chat, for example: &ldquo;Add a short summary after every reply&rdquo;
            </p>
          ) : (
            <ul className="space-y-2">
              {rules.map((rule) => {
                const isRenaming = renamingId === rule.id;
                return (
                  <li
                    key={rule.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-neutral-200 bg-white px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="mb-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            autoFocus
                            className="min-w-0 flex-1 rounded-lg border border-[#008982] px-2 py-0.5 text-xs focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (renameDraft.trim() && onRenameRule) {
                                onRenameRule(rule.id, renameDraft.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#008982] text-white"
                            aria-label="Save rule name"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="truncate font-semibold text-neutral-900">
                          {rule.name}
                        </p>
                      )}
                      <p className="text-[11px] text-neutral-600">
                        {rule.instruction}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {onRenameRule && !isRenaming && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(rule.id);
                            setRenameDraft(rule.name);
                          }}
                          className="text-neutral-400 hover:text-neutral-800"
                          aria-label={`Rename ${rule.name}`}
                          title="Rename"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleRule(rule.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          rule.enabled
                            ? 'bg-[#008982] text-white'
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        {rule.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRule(rule.id)}
                        className="text-neutral-400 hover:text-rose-600"
                        aria-label={`Delete ${rule.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
