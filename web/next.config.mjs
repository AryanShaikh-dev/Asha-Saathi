/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',

  // ── Security headers (T3.6) ─────────────────────────────────────────────
  async headers() {
    const sttWsOrigin = process.env.NEXT_PUBLIC_STT_WS_URL ?? 'ws://localhost:9000';
    const sttHttpOrigin = sttWsOrigin.replace(/^ws/, 'http');

    return [
      {
        source: '/(.*)',
        headers: [
          // Content Security Policy
          {
            key: 'Content-Security-Policy',
            value: [
              `default-src 'self'`,
              `script-src 'self' 'unsafe-inline' 'unsafe-eval'`,   // Next.js requires unsafe-eval in dev
              `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
              `font-src 'self' https://fonts.gstatic.com`,
              `connect-src 'self' ${sttHttpOrigin} ${sttWsOrigin}`,
              `img-src 'self' data:`,
              `media-src 'self' blob:`,
              `worker-src 'self' blob:`,
              `frame-ancestors 'none'`,
            ].join('; '),
          },
          // Prevent MIME sniffing
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // No referrer to external sites
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Mic only for self
          { key: 'Permissions-Policy', value: 'microphone=(self)' },
          // Prevent clickjacking
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
