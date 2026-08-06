import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LoginPage } from './features/auth/pages/LoginPage';
import { RegisterPage } from './features/auth/pages/RegisterPage';
import { ProtectedLayout } from './components/ProtectedLayout';
import { AppLayout } from './components/AppLayout';
import { NoteEditor } from './features/notes/components/NoteEditor';

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/register',
    element: <RegisterPage />,
  },
  {
    path: '/',
    element: <ProtectedLayout />,
    children: [
      {
        path: '',
        element: <Navigate to="/notes" replace />,
      },
      {
        path: 'notes',
        element: <AppLayout />,
        children: [
          {
            path: '',
            element: (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#6b7280' }}>
                <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Welcome to Notes</h2>
                <p>Select a note from the list or create a new one to get started.</p>
              </div>
            ),
          },
          {
            path: ':id',
            element: <NoteEditor />,
          },
        ],
      },
    ],
  },
]);
