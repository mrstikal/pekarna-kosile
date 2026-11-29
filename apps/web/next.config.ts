import path from 'node:path';
import type { NextConfig } from 'next';

const target = process.env.API_PROXY_TARGET ?? 'http://localhost:4000';
const root = path.resolve(process.cwd(), '../..');

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  turbopack: { root },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${target}/api/:path*` }];
  },
};

export default nextConfig;
