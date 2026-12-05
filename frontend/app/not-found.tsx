import Link from "next/link";
import { Home, Flame, Sparkles } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto my-20 flex max-w-lg flex-col items-center justify-center px-6 text-center">
      <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-white/10 bg-[#1C1F29] text-[#8B5CF6] shadow-lg shadow-[#8B5CF6]/10">
        <Sparkles className="h-10 w-10" />
      </div>
      <p className="text-xs font-bold uppercase tracking-widest text-[#EC4899]">
        404 • Page Not Found
      </p>
      <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
        This page isn&apos;t available
      </h1>
      <p className="mt-2 text-sm text-[#A1A1AA]">
        Sorry about that. The URL may have changed or doesn&apos;t exist on CLIPOZA.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#8B5CF6]/20 hover:opacity-95 transition-opacity"
        >
          <Home className="h-4 w-4" />
          <span>Go to Home</span>
        </Link>
        <Link
          href="/shorts"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#242631] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2c2f3d] transition-colors"
        >
          <Flame className="h-4 w-4 text-[#EC4899]" />
          <span>Browse Shorts</span>
        </Link>
      </div>
    </div>
  );
}
