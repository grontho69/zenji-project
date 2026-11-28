/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // native SQLite driver must not be bundled by webpack
    serverComponentsExternalPackages: ['better-sqlite3'],
  },
};

export default nextConfig;
