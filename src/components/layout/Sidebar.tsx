"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/", icon: "dashboard", label: "Dashboard" },
  { href: "/jobs", icon: "work", label: "Job Feed" },
  { href: "/saved-searches", icon: "saved_search", label: "Saved Searches" },
  { href: "/tracker", icon: "track_changes", label: "Tracker" },
  { href: "/profile", icon: "person", label: "Profile" },
];

export function Sidebar() {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  }

  return (
    <aside className="fixed left-0 top-0 h-full w-64 bg-surface-container-lowest border-r border-outline-variant/20 flex-col hidden md:flex z-30">
      {/* Branding */}
      <div className="p-6 border-b border-outline-variant/20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 cta-gradient rounded-lg flex items-center justify-center">
            <span
              className="material-symbols-outlined text-white"
              style={{ fontSize: "18px" }}
            >
              work_history
            </span>
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-primary leading-none">
              Architectural OS
            </p>
            <p className="text-[10px] text-on-surface-variant mt-0.5">
              Career Platform
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 group",
                active
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              )}
            >
              <span
                className="material-symbols-outlined"
                style={{
                  fontSize: "20px",
                  fontVariationSettings: active
                    ? "'FILL' 1, 'wght' 500, 'GRAD' 0, 'opsz' 24"
                    : "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
                }}
              >
                {item.icon}
              </span>
              <span className={cn("text-sm", active ? "font-bold" : "font-medium")}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* CTA */}
      <div className="p-4 border-t border-outline-variant/20">
        <Link
          href="/tracker"
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 cta-gradient text-white text-sm font-bold rounded-xl hover:opacity-90 transition-opacity"
        >
          <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>
            add
          </span>
          Add Application
        </Link>
      </div>

      {/* Footer */}
      <div className="p-3 space-y-0.5">
        {[
          { href: "/settings", icon: "settings", label: "Settings" },
          { href: "/support", icon: "help", label: "Support" },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all duration-150"
          >
            <span className="material-symbols-outlined" style={{ fontSize: "18px" }}>
              {item.icon}
            </span>
            <span className="text-sm font-medium">{item.label}</span>
          </Link>
        ))}
      </div>
    </aside>
  );
}
