import type { ReactNode } from 'react';
import '../../styles/member-section-header.css';

export function MemberSectionHeader({ title, subtitle, icon, children, className }: {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return <header className={`member-section-header${className ? ` ${className}` : ''}`}>
    <div className="member-section-header-inner">
      <div className="member-section-heading">
        <span className="member-section-mark" aria-hidden="true">{icon}</span>
        <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      </div>
      {children}
    </div>
  </header>;
}
