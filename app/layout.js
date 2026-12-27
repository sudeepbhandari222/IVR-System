/**
 * app/layout.js
 * Root Next.js layout loading bundled Inter + Devanagari fonts offline
 * and initializing the saved light/dark theme before hydration.
 */

import '@fontsource-variable/inter';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/700.css';
import './globals.css';
import './phone.css';

export const metadata = {
  title: 'Nagar Sathi | Voice-to-Web Bridge for Digital Governance',
  description:
    'Bridging basic keypad mobile phones and modern government web portals in Nepal through guided Nepali IVR, 35-second voice complaints, live ward events, and SMS replies.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('ns-ivr-theme')||'light'}catch{}",
          }}
        />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
