interface StatusBadgeProps {
  online: boolean;
}

export function StatusBadge({ online }: StatusBadgeProps) {
  if (online) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-status-normal-border bg-status-normal-bg px-2.5 py-1 text-xs font-semibold text-status-normal">
        <span
          className="h-2 w-2 rounded-full bg-status-normal"
          aria-hidden="true"
        />
        Online
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-status-offline-border bg-status-offline-bg px-2.5 py-1 text-xs font-semibold text-status-offline">
      <span
        className="h-2 w-2 rounded-full bg-status-offline"
        aria-hidden="true"
      />
      Offline
    </span>
  );
}
