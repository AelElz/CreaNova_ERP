'use client';
import { useState, ViewTransition, type ReactNode } from 'react';
import { smallScreen } from '@/lib/phone-bars';

/** The picture of a delivery. Same id on two pages = the browser moves one into the other (not on phones, where speed wins). */
export function DeliveryMedia({ id, children }: { id: string; children: ReactNode }) {
  const [small] = useState(smallScreen);
  return small ? children : <ViewTransition name={`delivery-${id}`} share="morph" default="none">{children}</ViewTransition>;
}
