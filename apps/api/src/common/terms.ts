/** Raise this when the terms (apps/web/src/app/terms/page.tsx) change: everyone is asked to accept them again. */
export const TERMS_VERSION = 3;
export const acceptedTerms = () => ({ termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION });
