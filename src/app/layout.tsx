import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { AppShell } from "@/src/components/app-shell";
import { APP_NAME } from "@/src/components/logo";
import "./globals.css";

// Made so that 0/O and 1/l/I cannot be confused, which matters when a digit is a grade.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin", "latin-ext"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: "Class records, grades and attendance for DepEd teachers, saved on your own device.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafbf9" },
    { media: "(prefers-color-scheme: dark)", color: "#17201b" },
  ],
};

/** Runs before the first paint, so the theme and a hidden sidebar never flash. */
const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.classList.add("dark");var c=localStorage.getItem("color");if(c)document.documentElement.dataset.color=c;if(localStorage.getItem("sidebar")==="hidden")document.documentElement.classList.add("no-board")}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
