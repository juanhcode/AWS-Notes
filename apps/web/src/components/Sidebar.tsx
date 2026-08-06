import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import { queryKeys } from '../lib/queryKeys';
import { useAuth } from '../features/auth/hooks/useAuth';
import { useState } from 'react';
import { TagManager } from '../features/tags/components/TagManager';

interface Tag {
  id: string;
  name: string;
  color: string;
  noteCount?: number;
}

interface SidebarProps {
  onMobileNavigate?: () => void;
}

export function Sidebar({ onMobileNavigate }: SidebarProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { logout } = useAuth();
  const queryClient = useQueryClient();
  const currentView = searchParams.get('view') || 'active';
  const currentTag = searchParams.get('tag');
  const [showTagManager, setShowTagManager] = useState(false);

  const { data: tagsData } = useQuery({
    queryKey: queryKeys.tags.list(),
    queryFn: () => apiClient<{ items: Tag[] }>('/api/tags'),
  });

  const tags = tagsData?.items || [];

  const emptyTrashMutation = useMutation({
    mutationFn: () => apiClient('/api/notes/trash', { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
    },
  });

  const handleViewChange = (view: string) => {
    navigate(`/notes?view=${view}`);
    onMobileNavigate?.();
  };

  const handleTagFilter = (tagId: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('tag', tagId);
    navigate(`/notes?${params.toString()}`);
    onMobileNavigate?.();
  };

  const handleCreateNote = async () => {
    try {
      const response = await apiClient<{ note: { id: string } }>('/api/notes', {
        method: 'POST',
        body: {},
      });
      navigate(`/notes/${response.note.id}`);
      onMobileNavigate?.();
    } catch (error) {
      console.error('Failed to create note:', error);
    }
  };

  const handleEmptyTrash = () => {
    if (window.confirm('Are you sure you want to permanently delete all notes in trash? This cannot be undone.')) {
      emptyTrashMutation.mutate();
    }
  };

  return (
    <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>
          Notes
        </h2>
        <button
          onClick={handleCreateNote}
          style={{
            width: '100%',
            padding: '0.5rem',
            backgroundColor: '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.875rem',
          }}
          aria-label="Create new note"
        >
          + New Note
        </button>
      </div>

      <div style={{ marginBottom: '1.5rem' }}>
        <h3 style={{ fontSize: '0.875rem', fontWeight: '600', marginBottom: '0.5rem', color: '#6b7280' }}>
          Views
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <button
            onClick={() => handleViewChange('active')}
            style={{
              padding: '0.5rem',
              textAlign: 'left',
              backgroundColor: currentView === 'active' ? '#eff6ff' : 'transparent',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
            aria-label="View active notes"
            aria-current={currentView === 'active' ? 'page' : undefined}
          >
            📝 Active
          </button>
          <button
            onClick={() => handleViewChange('archived')}
            style={{
              padding: '0.5rem',
              textAlign: 'left',
              backgroundColor: currentView === 'archived' ? '#eff6ff' : 'transparent',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
            aria-label="View archived notes"
            aria-current={currentView === 'archived' ? 'page' : undefined}
          >
            📦 Archived
          </button>
          <button
            onClick={() => handleViewChange('trashed')}
            style={{
              padding: '0.5rem',
              textAlign: 'left',
              backgroundColor: currentView === 'trashed' ? '#eff6ff' : 'transparent',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
            aria-label="View trashed notes"
            aria-current={currentView === 'trashed' ? 'page' : undefined}
          >
            🗑️ Trash
          </button>
          {currentView === 'trashed' && (
            <button
              onClick={handleEmptyTrash}
              style={{
                marginTop: '0.5rem',
                marginLeft: '0.5rem',
                padding: '0.5rem',
                fontSize: '0.75rem',
                backgroundColor: '#ef4444',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
              aria-label="Empty trash - permanently delete all trashed notes"
            >
              Empty Trash
            </button>
          )}
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
          <h3 style={{ fontSize: '0.875rem', fontWeight: '600', margin: 0, color: '#6b7280' }}>
            Tags
          </h3>
          <button
            onClick={() => setShowTagManager(true)}
            style={{
              padding: '0.25rem 0.5rem',
              fontSize: '0.75rem',
              backgroundColor: 'transparent',
              border: '1px solid #e5e7eb',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
            aria-label="Manage tags"
          >
            ⚙️
          </button>
        </div>
        {tags.length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: '#9ca3af' }}>No tags yet</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {tags.map((tag) => (
              <button
                key={tag.id}
                onClick={() => handleTagFilter(tag.id)}
                style={{
                  padding: '0.5rem',
                  textAlign: 'left',
                  backgroundColor: currentTag === tag.id ? '#eff6ff' : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '0.875rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <span
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    backgroundColor: tag.color,
                  }}
                />
                {tag.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <TagManager isOpen={showTagManager} onClose={() => setShowTagManager(false)} />

      <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid #e5e7eb' }}>
        <button
          onClick={() => logout()}
          style={{
            width: '100%',
            padding: '0.5rem',
            backgroundColor: 'transparent',
            border: '1px solid #e5e7eb',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.875rem',
          }}
          aria-label="Logout from account"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
