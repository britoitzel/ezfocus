import Link from "next/link";
import type { ReactNode } from "react";
import { DetectTimezone } from "@/components/detect-timezone";
import { NavLinks } from "@/components/nav-links";
import { requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user } = await requireUser();
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between px-4 py-2">
          <Link href="/dashboard" className="flex min-h-11 items-center font-bold text-primary">
            EZFocus
          </Link>
          <NavLinks />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">{children}</main>
      {!user.user_metadata.timezone_set && <DetectTimezone />}
    </>
  );
}
