import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Proof uploads go through server actions: allow up to 10 MB files plus form overhead.
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
  serverExternalPackages: ['nodemailer'],
  poweredByHeader: false,
  devIndicators: false,
  // Lets `next build` run into a separate folder while `next dev` keeps using .next.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
