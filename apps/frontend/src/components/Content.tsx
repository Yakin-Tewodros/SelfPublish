import type { ReactNode } from 'react';

export function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <span>✧</span>
      <p>{text}</p>
    </div>
  );
}
export function InfoPage({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <main className="page narrow info-page">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <div className="info-copy">{children}</div>
    </main>
  );
}
