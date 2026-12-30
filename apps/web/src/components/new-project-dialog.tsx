'use client';
import { useState } from 'react';
import { FolderPlus, Lock, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Brand, Project } from '@/lib/types';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';
import { cn } from '@/lib/utils';
import { tr } from '@/lib/i18n';

const AUDIENCE = [
  [false, Users, 'Publish to the team', 'Everyone sees it and gets a notification.'],
  [true, Lock, 'Only for me', 'Nobody else sees it, not even admins. No notification. You can publish it later.'],
] as const;

export function NewProjectDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated?: (p: Project) => void }) {
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [brand, setBrand] = useState<Brand>('CREANOVA');
  const [description, setDescription] = useState('');
  const [driveFolderUrl, setDrive] = useState('');
  const [dueDate, setDue] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const p = await api<Project>('/projects', {
        method: 'POST',
        json: { name, client: client || undefined, brand, description: description || undefined, driveFolderUrl: driveFolderUrl || undefined, dueDate: dueDate || undefined, isPrivate },
      });
      toast.success(p.isPrivate ? tr('Project “{name}” created, only for you', { name: p.name }) : tr('Project “{name}” published to the team', { name: p.name }));
      onCreated?.(p);
      onOpenChange(false);
      setName(''); setClient(''); setDescription(''); setDrive(''); setDue(''); setPrivate(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={tr('New project')} description={tr('A project groups every delivery for one client job.')} icon={<FolderPlus className="h-[18px] w-[18px]" />}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={tr('Project name')}><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} placeholder={tr('e.g. Puma — Running campaign')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr('Client')}><Input value={client} onChange={(e) => setClient(e.target.value)} placeholder={tr('Client name')} /></Field>
          <Field label={tr('Studio')}>
            <Select value={brand} onChange={(e) => setBrand(e.target.value as Brand)}>
              <option value="CREANOVA">CreaNova</option>
              <option value="ROLL_STUDIO">Roll Studio</option>
            </Select>
          </Field>
        </div>
        <Field label={tr('Due date (optional)')}><Input type="date" value={dueDate} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label={tr('Brief (optional)')}><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label={tr('Existing Google Drive folder (optional)')} hint={tr('Leave empty and the hub creates the folder for you when Drive is connected.')}>
          <Input type="url" value={driveFolderUrl} onChange={(e) => setDrive(e.target.value)} placeholder="https://drive.google.com/drive/folders/…" />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{tr('Who is this project for?')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {AUDIENCE.map(([value, Icon, label, hint]) => (
              <label key={label} className={cn('flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition focus-within:ring-2 focus-within:ring-teal-500/40', isPrivate === value ? 'border-teal-500 bg-teal-50' : 'border-line hover:bg-surface')}>
                <input type="radio" name="audience" checked={isPrivate === value} onChange={() => setPrivate(value)} className="sr-only" />
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', isPrivate === value ? 'bg-teal-500 text-white' : 'bg-surface text-muted')}><Icon className="h-[18px] w-[18px]" /></span>
                <span><span className="block text-sm font-semibold">{tr(label)}</span><span className="block text-xs text-muted">{tr(hint)}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button>
          <Button type="submit" loading={loading}>{isPrivate ? tr('Create for me') : tr('Create and publish')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
