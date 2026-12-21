import { useState } from 'react';
import type { ReactNode } from 'react';

const EMPTY_ICONS: ReactNode[] = [
  // <img
  //   key="favicon"
  //   src="/favicon.svg"
  //   alt=""
  //   width={38}
  //   height={38}
  //   className="empty-favicon"
  // />,
  // <svg
  //   key="book"
  //   viewBox="0 0 24 24"
  //   width={38}
  //   height={38}
  //   fill="none"
  //   stroke="currentColor"
  //   strokeWidth={1.6}
  //   strokeLinecap="round"
  //   strokeLinejoin="round"
  //   aria-hidden="true"
  // >
  //   <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
  //   <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  // </svg>,
  // <svg
  //   key="bookmark"
  //   viewBox="0 0 24 24"
  //   width={38}
  //   height={38}
  //   fill="none"
  //   stroke="currentColor"
  //   strokeWidth={1.6}
  //   strokeLinecap="round"
  //   strokeLinejoin="round"
  //   aria-hidden="true"
  // >
  //   <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  // </svg>,
  // <svg
  //   key="feather"
  //   viewBox="0 0 24 24"
  //   width={38}
  //   height={38}
  //   fill="none"
  //   stroke="currentColor"
  //   strokeWidth={1.6}
  //   strokeLinecap="round"
  //   strokeLinejoin="round"
  //   aria-hidden="true"
  // >
  //   <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
  //   <line x1="16" y1="8" x2="2" y2="22" />
  //   <line x1="17.5" y1="15" x2="9" y2="15" />
  // </svg>,
  '◕_◕',
  ': ◉ ∧ ◉ :',
  'ヽ(°Д°)ノ',
  '(〇o〇)',
  '(　´_ゝ`)',
  '╮(︶︿︶)╭',
  '( ╹ -╹)?',
  'ಥ_ಥ',
  '(･o･)',
  '(╬ಠ益ಠ)',
  '(；￣Д￣)',
  '(╯°□°)╯彡┻━┻',
  '¯\\_(ツ)_/¯',
  '┐(￣ヘ￣)┌',
  '(・_・;)',
  '(＠_＠)',
  '乁(ツ)ㄏ',
  '╮(ツ)╭',
  '(¬_¬)',
  '┐(´～｀)┌',
];

export function Empty({ text }: { text: string }) {
  const [iconIndex] = useState(() =>
    Math.floor(Math.random() * EMPTY_ICONS.length),
  );
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden="true">
        {EMPTY_ICONS[iconIndex]}
      </span>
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
