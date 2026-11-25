'use client';
import { createContext, useContext } from 'react';

export const DeliveryContext = createContext<{ openDelivery: (projectId?: string) => void }>({ openDelivery: () => undefined });
export const useDelivery = () => useContext(DeliveryContext);
