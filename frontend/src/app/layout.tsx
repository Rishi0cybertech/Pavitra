import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pavitra — 3D Cybersecurity Suite, Zoloto Range & DRISHTI AI',
  description:
    'Founded & developed by Rishi Gauttam (B.Tech Cybersecurity 2nd Year). NPath network scanner, WaveTrace packet analyzer, NETRA attack labs, and the 15-domain Zoloto Cyber Range with DRISHTI AI.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="spatial-stage">
          <div className="spatial-grid" aria-hidden="true" />
          {children}
        </div>
      </body>
    </html>
  );
}
