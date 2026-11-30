import type { Metadata } from 'next';
import './globals.css';
import { ErrorBoundary } from '@/components/ErrorBoundary';

export const metadata: Metadata = {
  title: 'आशा साथी | Asha Saathi — Voice Health Visit Assistant',
  description:
    'AI-powered voice assistant for ASHA and Anganwadi health workers. Record home visits, extract structured data, and manage patient records — in Marathi, Hindi, and English.',
  keywords: 'ASHA worker, Anganwadi, health visit, voice assistant, Marathi, Hindi, maternal health, India',
  authors: [{ name: 'WhisperFlow Hackathon Team' }],
  robots: 'noindex, nofollow', // synthetic test data — keep private
  viewport: 'width=device-width, initial-scale=1',
  themeColor: '#0d1117',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="mr" className="dark">
      <head>
        <meta name="color-scheme" content="dark" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className="antialiased">
        <ErrorBoundary>{children}</ErrorBoundary>
      </body>
    </html>
  );
}
