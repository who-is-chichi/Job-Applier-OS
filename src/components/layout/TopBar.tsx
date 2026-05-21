"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function TopBar() {
  return (
    <header className="fixed top-0 right-0 left-0 md:left-64 h-16 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant/20 z-20 flex items-center px-6 gap-4">
      {/* Search */}
      <div className="flex-1 max-w-md relative">
        <span
          className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          style={{ fontSize: "18px" }}
        >
          search
        </span>
        <input
          type="text"
          placeholder="Search jobs, companies, applications..."
          className="w-full pl-10 pr-4 py-2 text-sm bg-surface-container rounded-xl border-0 outline-none focus:ring-1 focus:ring-primary/40 text-on-surface placeholder:text-on-surface-variant/60"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 ml-auto">
        <button className="p-2 rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all" aria-label="Notifications">
          <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>
            notifications
          </span>
        </button>
        <button className="p-2 rounded-xl text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all" aria-label="Settings">
          <span className="material-symbols-outlined" style={{ fontSize: "20px" }}>
            settings
          </span>
        </button>
        <Avatar className="w-8 h-8 cursor-pointer">
          <AvatarImage src="https://ui-avatars.com/api/?name=Alex+Jordan&background=00143f&color=fff" alt="User profile" />
          <AvatarFallback className="bg-primary text-on-primary text-xs font-bold">AJ</AvatarFallback>
        </Avatar>
      </div>
    </header>
  );
}
