/** @type {import('next').NextConfig} */
const nextConfig = {
	// Optimizing images on request is too slow and memory hungry for small hosts
	images: { unoptimized: true },
};

export default nextConfig;
