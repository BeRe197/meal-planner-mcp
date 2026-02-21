import type {NextConfig} from "next";
import withPWA from "@ducanh2912/next-pwa";

const nextConfig: NextConfig = {
    output: "standalone",

    // Next.js 16 enables Turbopack by default. The next-pwa plugin adds a
    // webpack config internally; declaring an (empty) turbopack config
    // satisfies the requirement that both keys are present and silences the
    // build-time error.
    turbopack: {},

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
