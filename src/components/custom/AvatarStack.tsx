import Image from "next/image";
import type { ReferralConnection } from "@/lib/types";
import { cn } from "@/lib/utils";

interface AvatarStackProps {
  connections: ReferralConnection[];
  maxVisible?: number;
  size?: number;
}

export function AvatarStack({ connections, maxVisible = 3, size = 32 }: AvatarStackProps) {
  const visible = connections.slice(0, maxVisible);
  const remaining = connections.length - visible.length;

  return (
    <div className="flex items-center">
      {visible.map((conn, index) => (
        <div
          key={conn.id}
          className={cn(
            "rounded-full border-2 border-surface-container-lowest overflow-hidden bg-surface-container flex-shrink-0",
            index > 0 && "-ml-2"
          )}
          style={{ width: size, height: size }}
          title={`${conn.name} — ${conn.title}`}
        >
          <Image
            src={conn.avatar}
            alt={conn.name}
            width={size}
            height={size}
            className="object-cover"
          />
        </div>
      ))}
      {remaining > 0 && (
        <div
          className="-ml-2 rounded-full border-2 border-surface-container-lowest bg-surface-container flex items-center justify-center flex-shrink-0"
          style={{ width: size, height: size }}
        >
          <span className="text-[10px] font-black text-on-surface-variant">+{remaining}</span>
        </div>
      )}
    </div>
  );
}
