'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { useUploads } from '@/lib/uploads';
import type { Project, Submission, SubmissionType } from '@/lib/types';
import { typeLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';
import { Dropzone } from './dropzone';
import type { DeliveryTask } from './delivery-context';
import { NewProjectDialog } from './new-project-dialog';
import { plural, tr } from '@/lib/i18n';

const TYPES: SubmissionType[] = ['EDIT', 'FOOTAGE', 'DESIGN', 'DOCUMENT'];

export function NewDeliveryDialog({ open, onOpenChange, projectId, task }: { open: boolean; onOpenChange: (v: boolean) => void; projectId?: string; task?: DeliveryTask }) {
  const qc = useQueryClient();
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects'), enabled: open });
  const [project, setProject] = useState(projectId ?? '');
  const [type, setType] = useState<SubmissionType>('EDIT');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [showLink, setShowLink] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const { enqueue } = useUploads();
  const [newProject, setNewProject] = useState(false);

  useEffect(() => {
    if (open) {
      setProject(projectId ?? '');
      if (task) setTitle(task.title.slice(0, 160));
      setBusy(false);
    }
  }, [open, projectId, task]);

  function reset() {
    setTitle(''); setNote(''); setLink(''); setFiles([]); setShowLink(false); setType('EDIT'); setBusy(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return toast.error(tr('Pick a project'));
    if (!files.length && !link) return toast.error(tr('Attach a file or paste a link'));
    setBusy(true);
    try {
      // 1. Create the post right away…
      const s = await api<Submission>('/submissions', {
        method: 'POST',
        json: { taskId: task?.id, previousDeliveryId: task?.previousDeliveryId ?? undefined, projectId: project, title, type, note: note || undefined, externalUrl: link || undefined, fileCount: files.length },
      });
      // 2. …and let the upload tray send the files in the background (resumable).
      if (files.length) enqueue(files, { submissionId: s.id, label: s.title });
      toast.success(files.length ? plural(files.length, '“{title}” posted — {n} file uploading in the background', '“{title}” posted — {n} files uploading in the background', { title: s.title }) : tr('Delivered “{title}”', { title: s.title }));
      reset();
      onOpenChange(false);
      if (task) qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  }


  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => !busy && onOpenChange(v)}
        title={task ? tr('Deliver {id}', { id: task.label }) : tr('New delivery')}
        description={task ? tr('Posting this delivery moves the task to In review in {project}.', { project: task.projectName }) : tr('Post your work and notify the project team.')}
        icon={<Send className="h-[18px] w-[18px]" />}
        className="max-w-xl"
      >
        <form id="delivery-form" onSubmit={submit} className="space-y-5">
          {!task && <Field label={tr('Project')}>
            <div className="flex gap-2">
              <Select value={project} onChange={(e) => setProject(e.target.value)} required>
                <option value="">{tr('Choose a project…')}</option>
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}{p.client ? ` — ${p.client}` : ''}</option>
                ))}
              </Select>
              <Button type="button" variant="secondary" onClick={() => setNewProject(true)} className="h-11">{tr('New')}</Button>
            </div>
          </Field>}

          <div>
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{tr('What are you delivering?')}</span>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1 sm:grid-cols-4">
              {TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setType(t)}
                  className={cn('rounded-xl px-2 py-2 text-[13px] font-medium transition', type === t ? 'bg-card text-teal-700 shadow-sm' : 'text-muted hover:text-ink')}>
                  {typeLabel[t]}
                </button>
              ))}
            </div>
          </div>

          <Field label={tr('Title')} hint={tr('Use the same title again to post a new version (v2, v3…).')}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('e.g. Teaser 15s — Instagram')} required minLength={2} maxLength={160} />
          </Field>
          <Field label={tr('Note for the team (optional)')}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('What changed, what to check…')} />
          </Field>

          <Dropzone files={files} onChange={setFiles} />

          {showLink ? (
            <Field label={tr('Link (optional)')} hint={tr('Already uploaded somewhere? Paste the Drive / WeTransfer link.')}>
              <Input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://drive.google.com/…" />
            </Field>
          ) : (
            <button type="button" onClick={() => setShowLink(true)} className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-600 hover:text-teal-700">
              <Link2 className="h-4 w-4" /> {tr('Add a link instead')}
            </button>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>{tr('Cancel')}</Button>
            <Button type="submit" variant="accent" loading={busy}>
              {!busy && <Send className="h-4 w-4" />} {tr('Deliver')}
            </Button>
          </div>
        </form>
      </Dialog>
      <NewProjectDialog open={newProject} onOpenChange={setNewProject} onCreated={(p) => { setProject(p.id); qc.invalidateQueries({ queryKey: ['projects'] }); }} />
    </>
  );
}
