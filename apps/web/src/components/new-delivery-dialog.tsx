'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, upload } from '@/lib/api';
import type { Project, Submission, SubmissionType } from '@/lib/types';
import { typeLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';
import { Dropzone, ProgressBar } from './dropzone';
import { NewProjectDialog } from './new-project-dialog';

const TYPES: SubmissionType[] = ['EDIT', 'FOOTAGE', 'DESIGN', 'DOCUMENT'];

export function NewDeliveryDialog({ open, onOpenChange, projectId }: { open: boolean; onOpenChange: (v: boolean) => void; projectId?: string }) {
  const qc = useQueryClient();
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects'), enabled: open });
  const [project, setProject] = useState(projectId ?? '');
  const [type, setType] = useState<SubmissionType>('EDIT');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [showLink, setShowLink] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [newProject, setNewProject] = useState(false);

  useEffect(() => {
    if (open) {
      setProject(projectId ?? '');
      setProgress(null);
    }
  }, [open, projectId]);

  function reset() {
    setTitle(''); setNote(''); setLink(''); setFiles([]); setShowLink(false); setType('EDIT'); setProgress(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return toast.error('Pick a project');
    if (!files.length && !link) return toast.error('Attach a file or paste a link');
    const form = new FormData();
    form.append('projectId', project);
    form.append('title', title);
    form.append('type', type);
    if (note) form.append('note', note);
    if (link) form.append('externalUrl', link);
    files.forEach((f) => form.append('files', f));
    setProgress(0);
    try {
      const s = await upload<Submission>('/submissions', form, setProgress);
      toast.success(`Delivered “${s.title}”${s.version > 1 ? ` (v${s.version})` : ''} — the team can see it now`);
      reset();
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    } catch (err) {
      toast.error((err as Error).message);
      setProgress(null);
    }
  }

  const busy = progress !== null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => !busy && onOpenChange(v)}
        title="New delivery"
        description="Post your work — it’s saved in the right place and the team is notified in the feed."
        icon={<Send className="h-[18px] w-[18px]" />}
        className="max-w-xl"
      >
        <form id="delivery-form" onSubmit={submit} className="space-y-5">
          <Field label="Project">
            <div className="flex gap-2">
              <Select value={project} onChange={(e) => setProject(e.target.value)} required>
                <option value="">Choose a project…</option>
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.client ? ` — ${p.client}` : ''}</option>
                ))}
              </Select>
              <Button type="button" variant="secondary" onClick={() => setNewProject(true)} className="h-11">New</Button>
            </div>
          </Field>

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">What are you delivering?</span>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1 sm:grid-cols-4">
              {TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setType(t)}
                  className={cn('rounded-xl px-2 py-2 text-[13px] font-medium transition', type === t ? 'bg-white text-teal-700 shadow-sm' : 'text-muted hover:text-ink')}>
                  {typeLabel[t]}
                </button>
              ))}
            </div>
          </div>

          <Field label="Title" hint="Use the same title again to post a new version (v2, v3…).">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Teaser 15s — Instagram" required minLength={2} />
          </Field>
          <Field label="Note for the team (optional)">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed, what to check…" />
          </Field>

          <Dropzone files={files} onChange={setFiles} />

          {showLink ? (
            <Field label="Link (optional)" hint="Already uploaded somewhere? Paste the Drive / WeTransfer link.">
              <Input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://drive.google.com/…" />
            </Field>
          ) : (
            <button type="button" onClick={() => setShowLink(true)} className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-600 hover:text-teal-700">
              <Link2 className="h-4 w-4" /> Add a link instead
            </button>
          )}

          {busy && (
            <div className="space-y-1.5">
              <ProgressBar value={progress!} />
              <p className="text-xs text-muted">{progress! < 100 ? `Uploading… ${progress}%` : 'Processing…'}</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="accent" loading={busy}>
              {!busy && <Send className="h-4 w-4" />} Deliver
            </Button>
          </div>
        </form>
      </Dialog>
      <NewProjectDialog open={newProject} onOpenChange={setNewProject} onCreated={(p) => { setProject(p.id); qc.invalidateQueries({ queryKey: ['projects'] }); }} />
    </>
  );
}
