'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

type Conversation = {
  draft: string;
  setDraft: (text: string) => void;
  prompts: string[];
  send: () => void;
  clear: () => void;
};

const AssistantContext = createContext<Conversation | null>(null);

export const sampleReply = 'This is a sample reply. Live AI responses will appear here once connected.';

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState('');
  const [prompts, setPrompts] = useState<string[]>([]);

  function send() {
    const message = draft.trim();
    if (!message) return;
    setPrompts(previous => [...previous, message]);
    setDraft('');
  }

  return (
    <AssistantContext.Provider value={{ draft, setDraft, prompts, send, clear: () => setPrompts([]) }}>
      {children}
    </AssistantContext.Provider>
  );
}

export function useAssistant() {
  const conversation = useContext(AssistantContext);
  if (!conversation) throw new Error('AssistantProvider is required');
  return conversation;
}
