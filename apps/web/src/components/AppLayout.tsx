import { Outlet, useParams } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { NoteList } from '../features/notes/components/NoteList';
import { useState, useEffect } from 'react';

export function AppLayout() {
  const { id } = useParams();
  const [mobileView, setMobileView] = useState<'sidebar' | 'list' | 'editor'>('list');
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // When a note is selected, switch to editor on mobile
  useEffect(() => {
    if (id && isMobile) {
      setMobileView('editor');
    }
  }, [id, isMobile]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '250px 350px 1fr',
          height: '100vh',
          overflow: 'hidden',
        }}
        className="app-layout"
        data-mobile-view={mobileView}
      >
        <aside
          style={{
            borderRight: '1px solid #e5e7eb',
            overflow: 'auto',
          }}
          className="sidebar-zone"
        >
          <Sidebar onMobileNavigate={() => setMobileView('list')} />
        </aside>

        <div
          style={{
            borderRight: '1px solid #e5e7eb',
            overflow: 'auto',
          }}
          className="list-zone"
        >
          <NoteList onMobileNavigate={() => setMobileView('editor')} />
        </div>

        <main
          style={{
            overflow: 'auto',
          }}
          className="editor-zone"
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile navigation buttons */}
      {isMobile && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: 'white',
            borderTop: '1px solid #e5e7eb',
            display: 'flex',
            justifyContent: 'space-around',
            padding: '0.5rem',
          }}
          className="mobile-nav"
        >
          <button
            onClick={() => setMobileView('sidebar')}
            style={{
              flex: 1,
              padding: '0.5rem',
              backgroundColor: mobileView === 'sidebar' ? '#eff6ff' : 'transparent',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
            aria-label="View menu"
          >
            📁 Menu
          </button>
          <button
            onClick={() => setMobileView('list')}
            style={{
              flex: 1,
              padding: '0.5rem',
              backgroundColor: mobileView === 'list' ? '#eff6ff' : 'transparent',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
            aria-label="View notes list"
          >
            📝 Notes
          </button>
          {id && (
            <button
              onClick={() => setMobileView('editor')}
              style={{
                flex: 1,
                padding: '0.5rem',
                backgroundColor: mobileView === 'editor' ? '#eff6ff' : 'transparent',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
              aria-label="Edit note"
            >
              ✏️ Edit
            </button>
          )}
        </div>
      )}

      <style>{`
        @media (min-width: 768px) {
          .mobile-nav {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}
