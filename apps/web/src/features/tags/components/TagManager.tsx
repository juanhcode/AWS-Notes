import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/apiClient';
import { queryKeys } from '../../../lib/queryKeys';

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface TagManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TagManager({ isOpen, onClose }: TagManagerProps) {
  const queryClient = useQueryClient();
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#6b7280');

  const { data: tagsData } = useQuery({
    queryKey: queryKeys.tags.list(),
    queryFn: () => apiClient<{ items: Tag[] }>('/api/tags'),
    enabled: isOpen,
  });

  const tags = tagsData?.items || [];

  const updateTagMutation = useMutation({
    mutationFn: ({ id, name, color }: { id: string; name?: string; color?: string }) =>
      apiClient(`/api/tags/${id}`, {
        method: 'PATCH',
        body: { name, color },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tags.list() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
      setEditingTag(null);
      setNewName('');
      setNewColor('#6b7280');
    },
  });

  const deleteTagMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient(`/api/tags/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tags.list() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
    },
  });

  const handleEdit = (tag: Tag) => {
    setEditingTag(tag);
    setNewName(tag.name);
    setNewColor(tag.color);
  };

  const handleSave = () => {
    if (editingTag && newName.trim()) {
      updateTagMutation.mutate({
        id: editingTag.id,
        name: newName.trim(),
        color: newColor,
      });
    }
  };

  const handleDelete = (tag: Tag) => {
    if (window.confirm(`Delete tag "${tag.name}"? It will be removed from all notes.`)) {
      deleteTagMutation.mutate(tag.id);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tag-manager-title"
    >
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '8px',
          padding: '1.5rem',
          maxWidth: '500px',
          width: '90%',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="tag-manager-title" style={{ marginTop: 0, marginBottom: '1rem' }}>
          Manage Tags
        </h2>

        {tags.length === 0 ? (
          <p style={{ color: '#6b7280' }}>No tags yet. Create tags while editing notes.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {tags.map((tag) => (
              <div
                key={tag.id}
                style={{
                  padding: '0.75rem',
                  border: '1px solid #e5e7eb',
                  borderRadius: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                {editingTag?.id === tag.id ? (
                  <>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      style={{
                        flex: 1,
                        padding: '0.25rem 0.5rem',
                        border: '1px solid #e5e7eb',
                        borderRadius: '4px',
                      }}
                      autoFocus
                    />
                    <input
                      type="color"
                      value={newColor}
                      onChange={(e) => setNewColor(e.target.value)}
                      style={{ width: '40px', height: '30px' }}
                      aria-label="Tag color"
                    />
                    <button
                      onClick={handleSave}
                      style={{
                        padding: '0.25rem 0.5rem',
                        backgroundColor: '#10b981',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                      }}
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingTag(null)}
                      style={{
                        padding: '0.25rem 0.5rem',
                        backgroundColor: '#6b7280',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                      }}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <span
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        backgroundColor: tag.color,
                      }}
                    />
                    <span style={{ flex: 1 }}>{tag.name}</span>
                    <button
                      onClick={() => handleEdit(tag)}
                      style={{
                        padding: '0.25rem 0.5rem',
                        backgroundColor: '#3b82f6',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                      }}
                      aria-label={`Edit tag ${tag.name}`}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(tag)}
                      style={{
                        padding: '0.25rem 0.5rem',
                        backgroundColor: '#ef4444',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                      }}
                      aria-label={`Delete tag ${tag.name}`}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}

        <button
          onClick={onClose}
          style={{
            marginTop: '1rem',
            width: '100%',
            padding: '0.5rem',
            backgroundColor: '#e5e7eb',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
}
