import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/apiClient';
import { queryKeys } from '../../../lib/queryKeys';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface UseAutosaveProps {
  noteId: string;
  title: string;
  body: string;
  enabled: boolean;
}

export function useAutosave({ noteId, title, body, enabled }: UseAutosaveProps) {
  const queryClient = useQueryClient();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const timeoutRef = useRef<NodeJS.Timeout>();
  const retryCountRef = useRef(0);
  const lastSavedRef = useRef({ title: '', body: '' });

  const saveMutation = useMutation({
    mutationFn: async (data: { title: string; body: string }) => {
      return apiClient(`/api/notes/${noteId}`, {
        method: 'PATCH',
        body: data,
      });
    },
    onSuccess: () => {
      setSaveStatus('saved');
      retryCountRef.current = 0;
      lastSavedRef.current = { title, body };
      
      // Invalidate queries to refresh list
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.lists() });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes.detail(noteId) });

      // Reset to idle after 2 seconds
      setTimeout(() => {
        setSaveStatus('idle');
      }, 2000);
    },
    onError: () => {
      setSaveStatus('error');
      
      // Exponential backoff retry
      const backoffDelay = Math.min(1000 * Math.pow(2, retryCountRef.current), 30000);
      retryCountRef.current++;

      setTimeout(() => {
        if (enabled) {
          triggerSave();
        }
      }, backoffDelay);
    },
  });

  const triggerSave = () => {
    if (!enabled) return;

    // Don't save if content hasn't changed
    if (lastSavedRef.current.title === title && lastSavedRef.current.body === body) {
      return;
    }

    setSaveStatus('saving');
    saveMutation.mutate({ title, body });
  };

  // Debounced autosave (800ms)
  useEffect(() => {
    if (!enabled) return;

    // Clear existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Don't trigger on initial load if content matches
    if (lastSavedRef.current.title === '' && lastSavedRef.current.body === '') {
      lastSavedRef.current = { title, body };
      return;
    }

    // Set new timeout
    timeoutRef.current = setTimeout(() => {
      triggerSave();
    }, 800);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [title, body, enabled]);

  return {
    saveStatus,
    triggerSave,
  };
}
