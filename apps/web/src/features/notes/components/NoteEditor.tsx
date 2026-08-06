import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { apiClient } from '../../../lib/apiClient';
import { queryKeys } from '../../../lib/queryKeys';
import { useAutosave } from '../hooks/useAutosave';
import { SaveStatus } from './SaveStatus';
import { MarkdownPreview } from './MarkdownPreview';
import { TagPicker } from './TagPicker';

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface Note {
  id: string;
  title: string;
  body: string;
  isPinned: boolean;
  tags: Tag[];
  archivedAt: string | null;
  deletedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export function NoteEditor() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const { data: noteData, isLoading } = useQuery({
    queryKey: queryKeys.notes.detail(id!),
    queryFn: () => apiClient<{ note: Note }>(`/api/notes/${id}`),
    enabled: !!id,
  });

  const note = noteData?.note;

  // Sync state with loaded note
  useEffect(() => {
    if (note) {
      setTitle(note.title);
      setBody(note.body);
    }
  }, [note?.id]);

  const { saveStatus, triggerSave } = useAutosave({
    noteId: id!,
    title,
    body,
    enabled: !!id,
  });

  const togglePinMutation = useMutation({
    mutationFn: (isPinned: boolean) =>
      apiClient(`/api/notes/${id}`, {
        method: 'PATCH',
        body: { isPinned },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.detail(id!) });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (archived: boolean) =>
      apiClient(`/api/notes/${id}/archive`, {
        method: 'POST',
        body: { archived },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.detail(id!) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiClient(`/api/notes/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () =>
      apiClient(`/api/notes/${id}/restore`, {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.detail(id!) });
    },
  });

  if (isLoading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <div style={{ display: 'inline-block', width: '40px', height: '40px', border: '4px solid #e5e7eb', borderTopColor: '#3b82f6', borderRadius: '50%', animation: 'spin 1s linear infinite' }}>
          <span className="sr-only">Loading note...</span>
        </div>
        <style>{`
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  if (!note) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Note not found</h2>
        <p style={{ color: '#6b7280', marginBottom: '1rem' }}>
          This note doesn't exist or you don't have access to it.
        </p>
      </div>
    );
  }

  const handleDelete = () => {
    if (window.confirm('Move this note to trash?')) {
      deleteMutation.mutate();
    }
  };

  const handleRestore = () => {
    restoreMutation.mutate();
  };

  const isDeleted = !!note.deletedAt;
  const isArchived = !!note.archivedAt;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Toolbar */}
      <div style={{
        padding: '1rem',
        borderBottom: '1px solid #e5e7eb',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
      }}>
        <SaveStatus status={saveStatus} />

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {isDeleted ? (
            <button
              onClick={handleRestore}
              style={{
                padding: '0.5rem 1rem',
                fontSize: '0.875rem',
                backgroundColor: '#10b981',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Restore
            </button>
          ) : (
            <>
              <button
                onClick={() => setShowPreview(!showPreview)}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.875rem',
                  backgroundColor: showPreview ? '#3b82f6' : '#e5e7eb',
                  color: showPreview ? 'white' : '#374151',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
                aria-label={showPreview ? 'Switch to edit mode' : 'Switch to preview mode'}
              >
                {showPreview ? 'Edit' : 'Preview'}
              </button>

              <button
                onClick={() => togglePinMutation.mutate(!note.isPinned)}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.875rem',
                  backgroundColor: 'transparent',
                  border: '1px solid #e5e7eb',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
                title={note.isPinned ? 'Unpin note' : 'Pin note'}
                aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
              >
                {note.isPinned ? '📌' : '📍'}
              </button>

              <button
                onClick={() => archiveMutation.mutate(!isArchived)}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.875rem',
                  backgroundColor: 'transparent',
                  border: '1px solid #e5e7eb',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
                aria-label={isArchived ? 'Unarchive note' : 'Archive note'}
              >
                {isArchived ? 'Unarchive' : 'Archive'}
              </button>

              <button
                onClick={handleDelete}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.875rem',
                  backgroundColor: 'transparent',
                  color: '#ef4444',
                  border: '1px solid #ef4444',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
                aria-label="Delete note"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tags */}
      {!isDeleted && (
        <div style={{ padding: '1rem', borderBottom: '1px solid #e5e7eb' }}>
          <TagPicker noteId={id!} currentTags={note.tags} />
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: '1rem' }}>
        {showPreview ? (
          <MarkdownPreview content={body} />
        ) : (
          <>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title..."
              disabled={isDeleted}
              style={{
                width: '100%',
                padding: '0.5rem',
                fontSize: '1.5rem',
                fontWeight: 'bold',
                border: 'none',
                outline: 'none',
                marginBottom: '1rem',
              }}
              aria-label="Note title"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Start writing..."
              disabled={isDeleted}
              style={{
                width: '100%',
                minHeight: '400px',
                padding: '0.5rem',
                fontSize: '1rem',
                border: 'none',
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'monospace',
              }}
              aria-label="Note body"
            />
          </>
        )}
      </div>
    </div>
  );
}
