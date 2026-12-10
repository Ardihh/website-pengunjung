interface StatusBadgeProps {
  online: boolean;
  showLiveTag?: boolean;
}

export function StatusBadge({ online, showLiveTag = false }: StatusBadgeProps) {
  if (online) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-pill bg-status-normal-bg px-3 py-1 text-xs font-semibold text-status-normal">
          <span
            className="h-2 w-2 rounded-full bg-status-normal-titik"
            aria-hidden="true"
          />
          Online
        </span>
        {showLiveTag && (
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-hangat px-2.5 py-1 text-xs font-bold text-teks">
            <span className="h-2 w-2 rounded-full bg-teks" aria-hidden="true" />
            Live
          </span>
        )}
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-pill bg-status-offline-bg px-3 py-1 text-xs font-semibold text-status-offline">
      <span
        className="h-2 w-2 rounded-full bg-teks-sekunder"
        aria-hidden="true"
      />
      Offline
    </span>
  );
}
