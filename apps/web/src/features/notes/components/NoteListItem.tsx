import { Link, useParams } from 'react-router-dom';

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface NoteItem {
  id: string;
  title: string;
  excerpt: string;
  isPinned: boolean;
  tags: Tag[];
  updatedAt: string;
}

interface NoteListItemProps {
  note: NoteItem;
  onMobileNavigate?: () => void;
}

function formatRelativeDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`;
  return `${Math.floor(diffDays / 365)}y ago`;
}

export function NoteListItem({ note, onMobileNavigate }: NoteListItemProps) {
  const { id: currentNoteId } = useParams();
  const isSelected = currentNoteId === note.id;

  return (
    <Link
      to={`/notes/${note.id}`}
      onClick={onMobileNavigate}
      style={{
        display: 'block',
        padding: '1rem',
        borderBottom: '1px solid #e5e7eb',
        backgroundColor: isSelected ? '#eff6ff' : 'white',
        textDecoration: 'none',
        color: 'inherit',
      }}
      onMouseEnter={(e) => {
        if (!isSelected) e.currentTarget.style.backgroundColor = '#f9fafb';
      }}
      onMouseLeave={(e) => {
        if (!isSelected) e.currentTarget.style.backgroundColor = 'white';
      }}
      aria-label={`Open note: ${note.title || 'Untitled'}`}
      aria-current={isSelected ? 'page' : undefined}
    >
      <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
        <h3 style={{
          fontSize: '0.875rem',
          fontWeight: '600',
          margin: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          flex: 1,
        }}>
          {note.isPinned && <span style={{ marginRight: '0.25rem' }}>📌</span>}
          {note.title || 'Untitled'}
        </h3>
        <span style={{ fontSize: '0.75rem', color: '#9ca3af', marginLeft: '0.5rem', flexShrink: 0 }}>
          {formatRelativeDate(note.updatedAt)}
        </span>
      </div>

      {note.excerpt && (
        <p style={{
          fontSize: '0.75rem',
          color: '#6b7280',
          margin: '0 0 0.5rem 0',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
        }}>
          {note.excerpt}
        </p>
      )}

      {note.tags.length > 0 && (
        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
          {note.tags.map((tag) => (
            <span
              key={tag.id}
              style={{
                fontSize: '0.75rem',
                padding: '0.125rem 0.5rem',
                borderRadius: '9999px',
                backgroundColor: tag.color,
                color: 'white',
              }}
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}
    </Link>
  );
}
