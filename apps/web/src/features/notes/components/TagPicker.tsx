import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/apiClient';
import { queryKeys } from '../../../lib/queryKeys';

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface TagPickerProps {
  noteId: string;
  currentTags: Tag[];
}

export function TagPicker({ noteId, currentTags }: TagPickerProps) {
  const queryClient = useQueryClient();
  const [showDropdown, setShowDropdown] = useState(false);
  const [newTagName, setNewTagName] = useState('');

  const { data: tagsData } = useQuery({
    queryKey: queryKeys.tags.list(),
    queryFn: () => apiClient<{ items: Tag[] }>('/api/tags'),
  });

  const allTags = tagsData?.items || [];
  const currentTagIds = new Set(currentTags.map(t => t.id));

  const updateTagsMutation = useMutation({
    mutationFn: (tagIds: string[]) =>
      apiClient(`/api/notes/${noteId}/tags`, {
        method: 'PUT',
        body: { tagIds },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.detail(noteId) });
    },
  });

  const createTagMutation = useMutation({
    mutationFn: (name: string) =>
      apiClient<{ tag: Tag }>('/api/tags', {
        method: 'POST',
        body: { name },
      }),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tags.list() });
      
      // Add new tag to note
      const newTagIds = [...currentTagIds, response.tag.id];
      updateTagsMutation.mutate(Array.from(newTagIds));
      
      setNewTagName('');
    },
  });

  const toggleTag = (tagId: string) => {
    const newTagIds = new Set(currentTagIds);
    if (newTagIds.has(tagId)) {
      newTagIds.delete(tagId);
    } else {
      newTagIds.add(tagId);
    }
    updateTagsMutation.mutate(Array.from(newTagIds));
  };

  const handleCreateTag = () => {
    if (newTagName.trim()) {
      createTagMutation.mutate(newTagName.trim());
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.875rem', color: '#6b7280' }}>Tags:</span>
        
        {currentTags.map((tag) => (
          <span
            key={tag.id}
            style={{
              fontSize: '0.75rem',
              padding: '0.25rem 0.5rem',
              borderRadius: '9999px',
              backgroundColor: tag.color,
              color: 'white',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
          >
            {tag.name}
            <button
              onClick={() => toggleTag(tag.id)}
              style={{
                background: 'none',
                border: 'none',
                color: 'white',
                cursor: 'pointer',
                padding: 0,
                marginLeft: '0.25rem',
                fontSize: '0.875rem',
              }}
              aria-label={`Remove tag ${tag.name}`}
            >
              ×
            </button>
          </span>
        ))}

        <button
          onClick={() => setShowDropdown(!showDropdown)}
          style={{
            padding: '0.25rem 0.5rem',
            fontSize: '0.75rem',
            backgroundColor: '#e5e7eb',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          + Add Tag
        </button>
      </div>

      {showDropdown && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: '0.5rem',
            backgroundColor: 'white',
            border: '1px solid #e5e7eb',
            borderRadius: '4px',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            padding: '0.5rem',
            minWidth: '200px',
            zIndex: 10,
          }}
        >
          <div style={{ marginBottom: '0.5rem' }}>
            <input
              type="text"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleCreateTag();
                }
              }}
              placeholder="Create new tag..."
              style={{
                width: '100%',
                padding: '0.25rem 0.5rem',
                fontSize: '0.75rem',
                border: '1px solid #e5e7eb',
                borderRadius: '4px',
              }}
            />
            {newTagName && (
              <button
                onClick={handleCreateTag}
                style={{
                  marginTop: '0.25rem',
                  width: '100%',
                  padding: '0.25rem',
                  fontSize: '0.75rem',
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                Create "{newTagName}"
              </button>
            )}
          </div>

          {allTags.length > 0 && (
            <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '0.5rem' }}>
              {allTags.map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => toggleTag(tag.id)}
                  style={{
                    width: '100%',
                    padding: '0.5rem',
                    fontSize: '0.75rem',
                    textAlign: 'left',
                    backgroundColor: currentTagIds.has(tag.id) ? '#eff6ff' : 'transparent',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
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
                  {currentTagIds.has(tag.id) && ' ✓'}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={() => setShowDropdown(false)}
            style={{
              marginTop: '0.5rem',
              width: '100%',
              padding: '0.25rem',
              fontSize: '0.75rem',
              backgroundColor: 'transparent',
              border: '1px solid #e5e7eb',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
