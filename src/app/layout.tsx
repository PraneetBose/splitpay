import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/context/ThemeContext';
import { SpiderWebOverlay } from '@/components/SpiderWebOverlay';
import { BatmanOverlay } from '@/components/BatmanOverlay';

export const metadata: Metadata = {
  title: 'SplitPay — Cross-Platform Group & Sub-Channel UPI Ledger',
  description: 'Production-Grade Group & Sub-Channel UPI Ledger with Realtime Sync, Gemini OCR Anti-Fraud & Deep Intent UPI Integration',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SplitPay',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#007AFF',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased selection:bg-accent/30 relative min-h-screen">
        <ThemeProvider>
          <SpiderWebOverlay />
          <BatmanOverlay />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

