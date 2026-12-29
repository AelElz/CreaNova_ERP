'use client';
import { createContext, useContext } from 'react';
import type { SubmissionType } from '@/lib/types';

export interface DeliveryTask {
  id: string;
  label: string;
  title: string;
  projectName: string;
  previousDeliveryId: string | null;
}
/** Starting values, e.g. the same title again so the hub files it as the next version. */
export interface DeliveryDraft { title: string; type: SubmissionType }

export const DeliveryContext = createContext<{ openDelivery: (projectId?: string, task?: DeliveryTask, draft?: DeliveryDraft) => void }>({ openDelivery: () => undefined });
export const useDelivery = () => useContext(DeliveryContext);
