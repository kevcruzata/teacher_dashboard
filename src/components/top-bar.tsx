"use client";

import { Moon, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { LogoMark } from "./logo";
import { SettingsDialog } from "./settings-dialog";
import { IconButton } from "./ui";

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Private browsing can block storage. The theme still changes for this visit.
  }
}

export function TopBar() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-lg">
          <LogoMark />
          <span className="text-2xl font-extrabold tracking-tight">Teach</span>
          <span className="sr-only">, go to dashboard</span>
        </Link>
        <div className="flex items-center gap-1">
          <p className="mr-1 flex items-center gap-2 whitespace-nowrap rounded-full border border-line px-3 py-1.5 text-sm text-muted sm:mr-2">
            <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
            <span>
              <span className="hidden sm:inline">Offline Ready · </span>Saved Locally
            </span>
          </p>
          <IconButton label="Switch between light and dark" onClick={toggleTheme}>
            <Moon className="size-5 dark:hidden" />
            <Sun className="hidden size-5 dark:block" />
          </IconButton>
          <IconButton label="Settings and backup" onClick={() => setSettingsOpen(true)}>
            <Settings className="size-5" />
          </IconButton>
        </div>
      </div>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </header>
  );
}
