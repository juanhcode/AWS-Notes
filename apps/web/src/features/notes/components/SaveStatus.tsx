import { SaveStatus as Status } from '../hooks/useAutosave';

interface SaveStatusProps {
  status: Status;
}

export function SaveStatus({ status }: SaveStatusProps) {
  const statusConfig = {
    idle: { text: '', color: '#6b7280' },
    saving: { text: 'Saving...', color: '#f59e0b' },
    saved: { text: 'Saved', color: '#10b981' },
    error: { text: 'Error saving - retrying...', color: '#ef4444' },
  };

  const config = statusConfig[status];

  if (status === 'idle') {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={{
        fontSize: '0.875rem',
        color: config.color,
        fontWeight: '500',
      }}
    >
      {config.text}
    </div>
  );
}
