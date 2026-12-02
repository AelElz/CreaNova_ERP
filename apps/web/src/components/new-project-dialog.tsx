'use client';
import { useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Brand, Project } from '@/lib/types';
import { Dialog } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';
import { tr } from '@/lib/i18n';

export function NewProjectDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated?: (p: Project) => void }) {
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [brand, setBrand] = useState<Brand>('CREANOVA');
  const [description, setDescription] = useState('');
  const [driveFolderUrl, setDrive] = useState('');
  const [dueDate, setDue] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const p = await api<Project>('/projects', {
        method: 'POST',
        json: { name, client: client || undefined, brand, description: description || undefined, driveFolderUrl: driveFolderUrl || undefined, dueDate: dueDate || undefined },
      });
      toast.success(tr('Project “{name}” created', { name: p.name }));
      onCreated?.(p);
      onOpenChange(false);
      setName(''); setClient(''); setDescription(''); setDrive(''); setDue('');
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
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{tr('Cancel')}</Button>
          <Button type="submit" loading={loading}>{tr('Create project')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
