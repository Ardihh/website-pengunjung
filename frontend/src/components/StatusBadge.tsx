import { Wifi, WifiOff } from "lucide-react";

interface StatusBadgeProps {
  online: boolean;
}

export function StatusBadge({ online }: StatusBadgeProps) {
  if (online) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-kebun-300 bg-kebun-100 px-2.5 py-1 text-xs font-semibold text-kebun-800">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-kebun-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-kebun-600" />
        </span>
        <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
        Online
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      Offline
    </span>
  );
}
