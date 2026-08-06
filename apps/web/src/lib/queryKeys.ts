// TanStack Query key factory for type-safe query keys

export const queryKeys = {
  // User queries
  user: {
    current: () => ['user', 'current'] as const,
  },

  // Notes queries
  notes: {
    all: () => ['notes'] as const,
    lists: () => ['notes', 'list'] as const,
    list: (filters: {
      q?: string;
      tag?: string;
      view?: string;
    }) => ['notes', 'list', filters] as const,
    detail: (id: string) => ['notes', 'detail', id] as const,
  },

  // Tags queries
  tags: {
    all: () => ['tags'] as const,
    list: () => ['tags', 'list'] as const,
    detail: (id: string) => ['tags', 'detail', id] as const,
  },
} as const;
