/**
 * next.config.mjs
 * Next.js configuration for Nagar Sathi IVR Studio.
 * Supports both local full-stack dev (`app/api` enabled) and static
 * export for GitHub Pages (`GITHUB_PAGES=true`).
 */
const isGitHubPages = process.env.GITHUB_PAGES === 'true';
const basePath = isGitHubPages ? '/IVR-System' : '';

const nextConfig = {
  devIndicators: false,
  ...(isGitHubPages
    ? {
        output: 'export',
        basePath,
        assetPrefix: `${basePath}/`,
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
