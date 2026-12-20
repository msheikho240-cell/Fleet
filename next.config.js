/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  async rewrites() {
    // Photos uploaded after the build are not served from /public in production,
    // so anything under /uploads that isn't a static file goes to the file API.
    return [{ source: "/uploads/:path*", destination: "/api/files/:path*" }];
  },
};

module.exports = nextConfig;
