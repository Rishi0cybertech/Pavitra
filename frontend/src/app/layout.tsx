import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pavitra — NPath, WaveTrace, NETRA & Zoloto Cyber Range',
  description:
    'Cross-platform cybersecurity suite with Next.js UI: NPath scanner, WaveTrace packet analyzer, NETRA offensive labs, and Zoloto 15-domain cyber range guided by DRISHTI AI.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
