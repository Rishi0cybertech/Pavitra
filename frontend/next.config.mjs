import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

/** @type {import('next').NextConfig} */
export default function nextConfig(phase) {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    ...(!isDev ? { output: 'export' } : {}),
    trailingSlash: true,
    images: {
      unoptimized: true,
    },
    ...(isDev
      ? {
          async rewrites() {
            return [
              {
                source: '/api/:path*',
                destination: 'http://127.0.0.1:5050/api/:path*',
              },
            ];
          },
        }
      : {}),
  };
}
