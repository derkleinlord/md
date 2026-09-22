import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';

export function PageTitle({ title, subtitle, eyebrow, actions }: { title: string; subtitle: string; eyebrow: string; actions?: ReactNode }) {
  return <section className="page-title"><div><span className="eyebrow violet"><Sparkles size={14}/>{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>{actions&&<div className="page-actions">{actions}</div>}</section>;
}
