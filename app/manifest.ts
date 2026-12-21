import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "Goals Bingo",
        short_name: "Goals Bingo",
        description: "A yearly goals bingo game for you and your friends.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#f7f6f2",
        theme_color: "#82dfc0",
        icons: [
            { src: "/goals-bingo-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
            { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
    };
}
