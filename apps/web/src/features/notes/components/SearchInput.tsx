import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export function SearchInput() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [value, setValue] = useState(searchParams.get('q') || '');
  const isInitialMount = useRef(true);

  // Debounce search with 300ms delay
  useEffect(() => {
    // Skip on initial mount
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (value) {
        params.set('q', value);
      } else {
        params.delete('q');
      }
      setSearchParams(params, { replace: true });
    }, 300);

    return () => clearTimeout(timer);
  }, [value]);

  // Sync with URL changes (e.g., back button)
  useEffect(() => {
    const q = searchParams.get('q') || '';
    if (q !== value) {
      setValue(q);
    }
  }, [searchParams.get('q')]);

  return (
    <input
      type="search"
      placeholder="Search notes..."
      value={value}
      onChange={(e) => setValue(e.target.value)}
      style={{
        width: '100%',
        padding: '0.5rem',
        fontSize: '0.875rem',
        border: '1px solid #e5e7eb',
        borderRadius: '4px',
      }}
      aria-label="Search notes"
    />
  );
}
