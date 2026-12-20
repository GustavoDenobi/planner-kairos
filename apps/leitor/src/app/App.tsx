import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { CategoriesPage } from '../pages/CategoriesPage';
import { PiecePage } from '../pages/PiecePage';
import { PrivacyPage } from '../pages/PrivacyPage';
import { RepertoirePage } from '../pages/RepertoirePage';
import { SetlistPage } from '../pages/SetlistPage';
import { SetlistsPage } from '../pages/SetlistsPage';
import { ToolsPage } from '../pages/ToolsPage';
import { ScorePage } from '../reader/ScorePage';
import { SetlistReaderPage } from '../reader/SetlistReaderPage';
import { AppLayout } from './AppLayout';
import { ImportProvider } from './ImportProvider';
import { useAndroidBackButton } from './useAndroidBackButton';

function Root() {
  useAndroidBackButton();
  return (
    <ImportProvider>
      <Outlet />
    </ImportProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/repertorio', element: <RepertoirePage /> },
          { path: '/repertorio/categorias', element: <CategoriesPage /> },
          { path: '/repertorio/:pieceId', element: <PiecePage /> },
          { path: '/setlist', element: <SetlistsPage /> },
          { path: '/setlist/:setlistId', element: <SetlistPage /> },
          { path: '/ferramentas', element: <ToolsPage /> },
          { path: '/privacidade', element: <PrivacyPage /> },
        ],
      },
      { path: '/partitura/:fileId', element: <ScorePage /> },
      { path: '/setlist/:setlistId/leitor/:position', element: <SetlistReaderPage /> },
      { path: '*', element: <Navigate to="/repertorio" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
