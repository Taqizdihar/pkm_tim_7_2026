import { Leaf } from 'lucide-react';
import './assistantTyping.css';

export function AssistantTypingIndicator({ stage = 'Sedang menyiapkan jawaban…' }: { stage?: string }) {
  return <div className="assistant-typing" role="status" aria-atomic="true">
    <Leaf size={18} aria-hidden="true"/>
    <span>{stage}</span>
    <span className="assistant-typing-dots" aria-hidden="true"><i/><i/><i/></span>
  </div>;
}
