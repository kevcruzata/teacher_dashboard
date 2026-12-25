import type { Metadata } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { TopBar } from "@/src/components/top-bar";
import "./globals.css";

const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: "Teach", template: "%s | Teach" },
  description: "Class records, grades and attendance for DepEd teachers, saved on your own device.",
};

/** Runs before the first paint, so a dark-mode user never sees a light flash. */
const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.classList.add("dark")}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${hanken.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <TopBar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      </body>
    </html>
  );
}
