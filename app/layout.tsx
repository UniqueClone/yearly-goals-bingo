import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import { ServiceWorker } from "@/components/service-worker";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const body = Geist({ variable: "--font-body", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"] });

export const metadata: Metadata = {
    title: { default: "Goals Bingo", template: "%s · Goals Bingo" },
    description: "A yearly goals bingo game for you and your friends.",
    applicationName: "Goals Bingo",
    appleWebApp: { capable: true, title: "Goals Bingo", statusBarStyle: "default" },
    icons: { icon: "/goals-bingo-icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#f7f6f2" },
        { media: "(prefers-color-scheme: dark)", color: "#121413" },
    ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
    return (
        <html lang="en" className={`${body.variable} ${display.variable} h-full antialiased`}>
            <body className="flex min-h-full flex-col">
                <ToastProvider>{children}</ToastProvider>
                <ServiceWorker />
                <Analytics />
            </body>
        </html>
    );
}
