import type { Metadata } from 'next';
import { Outfit, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-outfit',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Xylorix — FRST Exchange',
  description:
    'Dark-theme cryptocurrency exchange for trading FRST in Krons (₭) with live 5-second directional charts.',
  openGraph: {
    title: 'Xylorix — FRST Exchange',
    description:
      'Trade FRST in Krons (₭) with live 5-second directional charts.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Xylorix — FRST Exchange',
    description:
      'Trade FRST in Krons (₭) with live 5-second directional charts.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${outfit.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#080B11] font-sans text-[#EEF2F8] antialiased selection:bg-sky-500/30 selection:text-sky-100"
      >
        {children}
      </body>
    </html>
  );
}
