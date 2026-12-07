import { Leaf } from 'lucide-react';
import type { ReactNode } from 'react';

export function Brand({mark}: {mark?: ReactNode}) {
  return <div className="app-brand">{mark ?? <span className="app-brand__mark"><Leaf size={23} fill="currentColor" strokeWidth={1.2} aria-hidden="true" /></span>}<span><strong>Dewi Sri</strong><small>Asisten Virtual</small></span></div>;
}
