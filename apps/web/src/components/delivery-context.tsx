'use client';
import { createContext, useContext } from 'react';

export interface DeliveryTask {
  id: string;
  label: string;
  title: string;
  projectName: string;
  previousDeliveryId: string | null;
}

export const DeliveryContext = createContext<{ openDelivery: (projectId?: string, task?: DeliveryTask) => void }>({ openDelivery: () => undefined });
export const useDelivery = () => useContext(DeliveryContext);
