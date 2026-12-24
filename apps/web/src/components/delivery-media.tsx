import { ViewTransition, type ReactNode } from 'react';

/** The picture of a delivery. Same id on two pages = the browser moves one into the other. */
export function DeliveryMedia({ id, children }: { id: string; children: ReactNode }) {
  return <ViewTransition name={`delivery-${id}`} share="morph" default="none">{children}</ViewTransition>;
}
