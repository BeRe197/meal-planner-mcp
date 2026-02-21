import type {NextConfig} from "next";
import withPWA from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
    output: "standalone",

    // When running the dev server directly (outside Docker), proxy /api/* to
    // the backend on port 8000. In Docker, nginx handles this instead.
    async rewrites() {
        return [
            {
                source: "/api/:path*",
                destination: `${process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000"}/api/:path*`,
            },
        ];
    },
};

export default withPWA({
    dest: "public",
    disable: process.env.NODE_ENV === "development",
    reloadOnOnline: true,
    workboxOptions: {
        disableDevLogs: true,
    },
})(nextConfig);
