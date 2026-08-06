import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiClient } from '../../../lib/apiClient';
import { queryKeys } from '../../../lib/queryKeys';
import { NoteListItem } from './NoteListItem';
import { SearchInput } from './SearchInput';
import { useEffect, useRef } from 'react';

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

interface NotesResponse {
  items: NoteItem[];
  nextCursor: string | null;
}

interface NoteListProps {
  onMobileNavigate?: () => void;
}

export function NoteList({ onMobileNavigate }: NoteListProps) {
  const [searchParams] = useSearchParams();
  const q = searchParams.get('q') || undefined;
  const tag = searchParams.get('tag') || undefined;
  const view = searchParams.get('view') || 'active';

  const observerTarget = useRef<HTMLDivElement>(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useInfiniteQuery({
    queryKey: queryKeys.notes.list({ q, tag, view }),
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (tag) params.set('tag', tag);
      if (view) params.set('view', view);
      if (pageParam) params.set('cursor', pageParam as string);
      params.set('limit', '20');

      return apiClient<NotesResponse>(`/api/notes?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: undefined,
  });

  // Infinite scroll observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0.1 },
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const allNotes = data?.pages.flatMap((page) => page.items) || [];
  const pinnedNotes = allNotes.filter((note) => note.isPinned);
  const unpinnedNotes = allNotes.filter((note) => !note.isPinned);

  if (isLoading) {
    return (
      <div style={{ padding: '1rem' }}>
        <SearchInput />
        <div style={{ textAlign: 'center', padding: '2rem' }}>Loading...</div>
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ padding: '1rem' }}>
        <SearchInput />
        <div style={{ textAlign: 'center', padding: '2rem', color: 'red' }}>
          Failed to load notes
        </div>
      </div>
    );
  }

  const hasSearchOrFilter = q || tag;
  const isEmpty = allNotes.length === 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '1rem', borderBottom: '1px solid #e5e7eb' }}>
        <SearchInput />
      </div>

      <div style={{ flex: 1, overflow: 'auto' }}>
        {isEmpty ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#6b7280' }}>
            {hasSearchOrFilter ? (
              <>
                <p style={{ fontSize: '1.125rem', marginBottom: '0.5rem' }}>No notes found</p>
                <p style={{ fontSize: '0.875rem' }}>Try adjusting your search or filters</p>
              </>
            ) : (
              <>
                <p style={{ fontSize: '1.125rem', marginBottom: '0.5rem' }}>No notes yet</p>
                <p style={{ fontSize: '0.875rem' }}>Click "New Note" to create your first note</p>
              </>
            )}
          </div>
        ) : (
          <>
            {pinnedNotes.length > 0 && (
              <div>
                <div style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.75rem',
                  fontWeight: '600',
                  color: '#6b7280',
                  backgroundColor: '#f9fafb',
                  textTransform: 'uppercase',
                }}>
                  Pinned
                </div>
                {pinnedNotes.map((note) => (
                  <NoteListItem
                    key={note.id}
                    note={note}
                    onMobileNavigate={onMobileNavigate}
                  />
                ))}
              </div>
            )}

            {unpinnedNotes.map((note) => (
              <NoteListItem
                key={note.id}
                note={note}
                onMobileNavigate={onMobileNavigate}
              />
            ))}

            <div ref={observerTarget} style={{ padding: '1rem', textAlign: 'center' }}>
              {isFetchingNextPage && <div>Loading more...</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
