'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import { useMe } from '@/lib/session';
import { useUploads } from '@/lib/uploads';
import type { Project, Submission, SubmissionType } from '@/lib/types';
import { typeLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';
import { Dropzone } from './dropzone';
import type { DeliveryDraft, DeliveryTask } from './delivery-context';
import { Disclosure } from './ui/disclosure';
import { lastProject, rememberProject } from '@/lib/recent';
import { NewProjectDialog } from './new-project-dialog';
import { plural, tr } from '@/lib/i18n';

const TYPES: SubmissionType[] = ['EDIT', 'FOOTAGE', 'DESIGN', 'DOCUMENT'];

/** What the files say about the work. People can still change it. */
function guessType(files: File[]): SubmissionType {
  // Browsers don't know camera formats, so the file ending decides when they say nothing.
  const is = (kind: string, endings: RegExp) => (f: File) => f.type.startsWith(kind) || endings.test(f.name);
  if (files.some((f) => /\.(mxf|braw|r3d)$/i.test(f.name))) return 'FOOTAGE';
  const videos = files.filter(is('video/', /\.(mov|mp4|avi|mkv|m4v)$/i)).length;
  if (videos) return videos > 3 ? 'FOOTAGE' : 'EDIT';
  return files.some(is('image/', /\.(jpe?g|png|heic|webp|gif|tiff?|arw|cr3|nef|dng)$/i)) ? 'DESIGN' : 'DOCUMENT';
}
/** Names that cameras, phones and editing apps give by themselves say nothing about the work. */
const GENERIC = /^(?:s[eé]quence|timeline|final|export|render|image|photo|vid[eé]o|untitled|sans|titre|img|dscf?|mvi|mov|vid|clip|gopr|gx|gh|dji|pxl|wa|whatsapp|screenshot|capture|copy|copie|at|[a-z]?)[\d().:-]*$|^[a-z]\d{3}[a-z\d]*$/i;
/** "teaser_15s-insta_v2.mp4" → "teaser 15s insta". Without its version, so a second upload lands on the same title. */
const titleFrom = (name: string) => {
  const t = name.replace(/\.[^.]+$/, '').replace(/[\s_-]*\bv\d+$|_v\d+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 160);
  if (t.split(/\s+/).every((word) => GENERIC.test(word))) return '';
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Drop the files and press Deliver: the project, title and type are filled in from what we know. */
export function NewDeliveryDialog({ open, onOpenChange, projectId, task, draft }: { open: boolean; onOpenChange: (v: boolean) => void; projectId?: string; task?: DeliveryTask; draft?: DeliveryDraft }) {
  const me = useMe();
  const qc = useQueryClient();
  const projects = useQuery({ queryKey: ['projects', 'all-active'], queryFn: () => api<Project[]>('/projects'), enabled: open });
  const [project, setProject] = useState(projectId ?? '');
  const [picked, setPicked] = useState<SubmissionType | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [more, setMore] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const { enqueue } = useUploads();
  const [newProject, setNewProject] = useState(false);

  useEffect(() => {
    if (open) {
      setProject((now) => projectId ?? (now || lastProject(me.id)));
      const start = task?.title ?? draft?.title;
      if (start) setTyped(start.slice(0, 160));
      if (draft) setPicked(draft.type);
      setBusy(false);
    }
  }, [open, projectId, task, draft, me.id]);
  const type = picked ?? (files.length ? guessType(files) : 'EDIT');
  const title = typed ?? (files[0] ? titleFrom(files[0].name) : '');
  // The same title in the same project becomes the next version: say so before it happens.
  const mine = useQuery({
    queryKey: ['feed', 'mine', me.id, project], enabled: open && !task && !draft && !!project,
    queryFn: () => api<{ items: Submission[] }>(`/submissions?authorId=${me.id}&projectId=${project}&take=50`).then((r) => r.items),
  });
  const same = !task && !draft && title.trim() ? (mine.data ?? []).filter((s) => s.title.trim().toLowerCase() === title.trim().toLowerCase()) : [];
  const next = same.length ? Math.max(...same.map((s) => s.version)) + 1 : 0;
  const known = projects.data?.some((p) => p.id === project);

  function reset() {
    setTyped(null); setNote(''); setLink(''); setFiles([]); setMore(false); setPicked(null); setBusy(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return toast.error(tr('Pick a project'));
    if (!files.length && !link) { setMore(true); return toast.error(tr('Attach a file or paste a link')); }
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
      rememberProject(me.id, project);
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
        title={task ? tr('Deliver {id}', { id: task.label }) : draft ? tr('Send new version') : tr('New delivery')}
        description={task ? tr('Posting this delivery moves the task to In review in {project}.', { project: task.projectName }) : undefined}
        className="max-w-lg"
      >
        <form id="delivery-form" onSubmit={submit} className="space-y-4">
          <Dropzone files={files} onChange={setFiles} compact />
          <Field label={tr('Title')} hint={next ? <span className="font-medium text-ink-2">{tr('You already delivered this title here. This will be v{n}.', { n: next })}</span> : files.length && !title ? tr('Give it a name the team will recognise.') : undefined}>
            <Input value={title} onChange={(e) => setTyped(e.target.value)} placeholder={tr('e.g. Teaser 15s — Instagram')} required minLength={2} maxLength={160} />
          </Field>
          {!task && !draft && <Field label={tr('Project')}>
            <Select value={known ? project : ''} onChange={(e) => (e.target.value === '+' ? setNewProject(true) : setProject(e.target.value))} required>
              <option value="">{tr('Choose a project…')}</option>
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.client ? ` — ${p.client}` : ''}</option>
              ))}
              <option value="+">{tr('+ New project')}</option>
            </Select>
          </Field>}
          <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', !more && '-rotate-90')} />{tr('Add a note or a link')}
            {files.length > 0 && <span className="font-normal">· {typeLabel[type]}</span>}
          </button>
          <Disclosure open={more}>
            <div className="space-y-4 p-0.5 pb-1">
              <Field label={tr('Note for the team')}>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('What changed, what to check…')} />
              </Field>
              <Field label={tr('Link')} hint={tr('Already uploaded somewhere? Paste the Drive / WeTransfer link.')}>
                <Input type="url" value={link} onChange={(e) => setLink(e.target.value)}
                  onBlur={() => { const l = link.trim(); if (l && !/^[a-z]+:\/\//i.test(l)) setLink(`https://${l}`); }}
                  onInvalid={() => { if (!more) { setMore(true); toast.error(tr('Check the link')); } }} placeholder="https://drive.google.com/…" />
              </Field>
              <Field label={tr('Kind of work')}>
                <Select value={type} onChange={(e) => setPicked(e.target.value as SubmissionType)}>
                  {TYPES.map((t) => <option key={t} value={t}>{typeLabel[t]}</option>)}
                </Select>
              </Field>
            </div>
          </Disclosure>
          <Button type="submit" size="lg" loading={busy} className="w-full justify-center">
            {!busy && <Send className="h-4 w-4" />} {tr('Deliver')}
          </Button>
        </form>
      </Dialog>
      <NewProjectDialog open={newProject} onOpenChange={setNewProject} onCreated={(p) => { setProject(p.id); qc.invalidateQueries({ queryKey: ['projects'] }); }} />
    </>
  );
}
