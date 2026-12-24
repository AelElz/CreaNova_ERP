'use client';

import { useState, type ReactElement } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { api, friendlyError } from '@/lib/api';
import type { Submission } from '@/lib/types';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Textarea } from './ui/input';
import { tr } from '@/lib/i18n';

export function RequestChanges({ delivery, trigger }: {
  delivery: Submission;
  trigger: (open: () => void) => ReactElement;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const save = useMutation({
    mutationFn: () => api(`/submissions/${delivery.id}/review`, {
      method: 'PATCH', json: { status: 'CHANGES_REQUESTED', note: note.trim() || undefined },
    }),
    onSuccess: () => {
      setOpen(false);
      qc.invalidateQueries({ queryKey: ['delivery', delivery.id] });
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      const name = delivery.author.name.split(' ')[0];
      toast.success(note.trim() ? tr('Sent back to {name} with your note', { name }) : tr('Sent back to {name}', { name }));
    },
    onError: (error) => toast.error(friendlyError(error)),
  });

  return <>
    {trigger(() => {
      setNote(delivery.reviewStatus === 'CHANGES_REQUESTED' ? delivery.reviewNote ?? '' : '');
      setOpen(true);
    })}
    <Dialog open={open} onOpenChange={(value) => !save.isPending && setOpen(value)}
      title={tr('Request changes')} description={delivery.title} icon={<RotateCcw size={18} />}>
      <form onSubmit={(event) => { event.preventDefault(); if (!save.isPending) save.mutate(); }} className="space-y-4">
        <Field label={tr('Note for the editor (optional)')}>
          <Textarea autoFocus rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={tr('What should change in the next delivery?')} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => setOpen(false)}>{tr('Cancel')}</Button>
          <Button type="submit" variant="accent" loading={save.isPending}>{tr('Request changes')}</Button>
        </div>
      </form>
    </Dialog>
  </>;
}
