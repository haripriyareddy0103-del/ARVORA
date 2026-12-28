import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { ownerFetch } from '../lib/ownerApi.ts';
import type { OwnerContentItem } from '../types.ts';

interface OwnerContentPageProps {
  onNotify: (msg: string) => void;
}

interface ContentFormState {
  title: string;
  category: string;
  summary: string;
  body: string;
  isPublished: boolean;
}

const EMPTY_FORM: ContentFormState = {
  title: '',
  category: 'Announcement',
  summary: '',
  body: '',
  isPublished: false,
};

const CATEGORIES = ['Announcement', 'Update', 'Program', 'Story', 'Resource', 'Page Copy'];

export function OwnerContentPage({ onNotify }: OwnerContentPageProps) {
  const [items, setItems] = useState<OwnerContentItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<OwnerContentItem | null>(null);
  const [form, setForm] = useState<ContentFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<OwnerContentItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await ownerFetch<{ items: OwnerContentItem[] }>('/content');
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load content.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredItems = items.filter((item) => {
    if (filter === 'published') return item.isPublished;
    if (filter === 'draft') return !item.isPublished;
    return true;
  });

  const openCreate = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (item: OwnerContentItem) => {
    setEditingItem(item);
    setForm({
      title: item.title,
      category: item.category || 'Announcement',
      summary: item.summary,
      body: item.body,
      isPublished: item.isPublished,
    });
    setFormError('');
    setEditorOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim() || !form.body.trim()) {
      setFormError('Title and content body are required.');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        const res = await ownerFetch<{ item: OwnerContentItem }>(
          `/content/${encodeURIComponent(editingItem.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title: form.title.trim(),
              category: form.category.trim() || 'Announcement',
              summary: form.summary.trim(),
              body: form.body.trim(),
              isPublished: form.isPublished,
            }),
          }
        );
        setItems((prev) => prev.map((it) => (it.id === editingItem.id ? res.item : it)));
        onNotify('Content updated.');
      } else {
        const res = await ownerFetch<{ item: OwnerContentItem }>('/content', {
          method: 'POST',
          body: JSON.stringify({
            title: form.title.trim(),
            category: form.category.trim() || 'Announcement',
            summary: form.summary.trim(),
            body: form.body.trim(),
            isPublished: form.isPublished,
          }),
        });
        setItems((prev) => [res.item, ...prev]);
        onNotify(res.item.isPublished ? 'Content published.' : 'Draft saved.');
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save content.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: OwnerContentItem) => {
    const nextPublished = !item.isPublished;
    setBusyId(item.id);
    try {
      const res = await ownerFetch<{ item: OwnerContentItem }>(
        `/content/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isPublished: nextPublished }),
        }
      );
      setItems((prev) => prev.map((it) => (it.id === item.id ? res.item : it)));
      onNotify(nextPublished ? `Published "${item.title}".` : `Unpublished "${item.title}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update publish state.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await ownerFetch<{ ok: boolean }>(`/content/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
      onNotify(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete content.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F2A21]">
            Content Management
          </h1>
          <p className="text-sm text-[#52665D] mt-1">
            Add, edit, publish, unpublish, or remove entries displayed on the ARVORA website.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2A21] hover:bg-[#174032] text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Content</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EBF1EE] rounded-lg">
        {(['all', 'published', 'draft'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
              filter === key
                ? 'bg-white text-[#0F2A21] shadow-sm'
                : 'text-[#52665D] hover:text-[#0F2A21]'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#DCE5E0] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-12 bg-[#EEF3F0] rounded" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="text-sm text-[#52665D]">
              {items.length === 0
                ? 'No content entries have been created yet.'
                : 'No content entries match this filter.'}
            </div>
            {items.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2A21] hover:bg-[#174032] text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Entry</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9F8] border-b border-[#E5ECE8] text-[11px] font-medium text-[#52665D]">
                  <th className="py-3 px-6">Title</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF] text-xs">
                {filteredItems.map((item) => {
                  const busy = busyId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#F7F9F8]">
                      <td className="py-3.5 px-6 max-w-sm">
                        <div className="font-medium text-[#0F2A21] truncate">{item.title}</div>
                        {item.summary && (
                          <div className="text-[#52665D] truncate mt-0.5">{item.summary}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#52665D] whitespace-nowrap">
                        {item.category}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            item.isPublished
                              ? 'text-[#1F513E] font-medium'
                              : 'text-[#6B8077] font-medium'
                          }
                        >
                          {item.isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#52665D] tabular-nums whitespace-nowrap">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-4">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleTogglePublish(item)}
                            className="font-medium text-[#1F513E] hover:underline underline-offset-4 cursor-pointer disabled:opacity-50"
                          >
                            {item.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEdit(item)}
                            className="inline-flex items-center gap-1 font-medium text-[#0F2A21] hover:underline underline-offset-4 cursor-pointer disabled:opacity-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex items-center gap-1 font-medium text-[#991B1B] hover:underline underline-offset-4 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE5E0] rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5ECE8] flex items-center justify-between gap-4">
              <h2 className="font-sans text-lg font-semibold text-[#0F2A21]">
                {editingItem ? 'Edit Content' : 'Add Content'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 text-[#52665D] hover:text-[#0F2A21] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="content-title"
                    className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                  >
                    Title
                  </label>
                  <input
                    id="content-title"
                    type="text"
                    required
                    maxLength={180}
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Enter content title"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="content-category"
                    className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="content-category"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] focus:outline-none focus:border-[#0F2A21]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="content-summary"
                  className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                >
                  Short Summary
                </label>
                <input
                  id="content-summary"
                  type="text"
                  maxLength={400}
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="Optional concise summary"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
                />
              </div>

              <div>
                <label
                  htmlFor="content-body"
                  className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                >
                  Body
                </label>
                <textarea
                  id="content-body"
                  required
                  rows={8}
                  maxLength={20000}
                  value={form.body}
                  onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                  placeholder="Write the full content..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21] resize-y"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#0F2A21] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
                  className="w-4 h-4 accent-[#0F2A21] rounded"
                />
                <span>Publish immediately on the website</span>
              </label>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]"
                >
                  {formError}
                </div>
              )}

              <div className="pt-3 border-t border-[#E5ECE8] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#52665D] hover:text-[#0F2A21] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#0F2A21] hover:bg-[#174032] disabled:opacity-60 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE5E0] rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="font-sans text-lg font-semibold text-[#0F2A21]">Delete content?</h2>
            <p className="text-sm text-[#52665D] leading-relaxed">
              This will permanently remove <span className="font-medium text-[#0F2A21]">{deleteTarget.title}</span> from your ARVORA database.
            </p>
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#52665D] hover:text-[#0F2A21] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={handleDelete}
                className="px-4 py-2 bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-60 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                {busyId === deleteTarget.id ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
