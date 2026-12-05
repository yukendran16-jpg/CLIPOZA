"use client";

import React, { useState, useEffect, Suspense } from "react";
import { usePathname } from "next/navigation";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
import AnimatedBackground from "./AnimatedBackground";

interface LayoutShellProps {
  children: React.ReactNode;
}

function NavbarFallback() {
  return (
    <header className="sticky top-0 z-50 flex h-14 w-full items-center justify-between border-b border-white/[0.08] bg-[#080808] px-3 sm:px-4" />
  );
}

function LayoutShellContent({ children }: LayoutShellProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Auto-collapse sidebar on smaller tablet screens only after client mount
  useEffect(() => {
    setIsMounted(true);
    const handleResize = () => {
      if (window.innerWidth < 1280 && window.innerWidth >= 768) {
        setIsCollapsed(true);
      } else if (window.innerWidth >= 1280) {
        setIsCollapsed(false);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setIsMobileOpen((prev) => !prev);
    } else {
      setIsCollapsed((prev) => !prev);
    }
  };

  const pathname = usePathname() ?? "";
  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isStudioPage = pathname.startsWith("/studio");
  const hideMainSidebar = isAuthPage || isStudioPage;

  // Ensure initial server and first client render share exact layout widths/states
  const effectiveCollapsed = isMounted ? isCollapsed : false;
  const effectiveMobileOpen = isMounted ? isMobileOpen : false;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#080808] text-white">
      <AnimatedBackground variant={isAuthPage ? "auth" : "app"} />

      {/* Top Fixed Navbar */}
      <Navbar onToggleSidebar={handleToggleSidebar} />

      {/* Main Body with Sidebar + Dynamic Content Viewport */}
      <div className="relative z-10 flex flex-1">
        {!hideMainSidebar && (
          <Sidebar
            isCollapsed={effectiveCollapsed}
            isMobileOpen={effectiveMobileOpen}
            onCloseMobile={() => setIsMobileOpen(false)}
          />
        )}

        {/* Content area: dynamically offsets according to sidebar state */}
        <main
          className={`flex-1 min-w-0 transition-all duration-200 min-h-[calc(100vh-3.5rem)] ${
            hideMainSidebar
              ? "w-full"
              : effectiveCollapsed
              ? "md:ml-[72px]"
              : "md:ml-60"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}

export default function LayoutShell({ children }: LayoutShellProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col bg-[#080808] text-white">
          <NavbarFallback />
          <main className="flex-1">{children}</main>
        </div>
      }
    >
      <LayoutShellContent>{children}</LayoutShellContent>
    </Suspense>
  );
}
