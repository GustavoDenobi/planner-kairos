import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { CategoriesPage } from '../pages/CategoriesPage';
import { PiecePage } from '../pages/PiecePage';
import { RepertoirePage } from '../pages/RepertoirePage';
import { SetlistsPage } from '../pages/SetlistsPage';
import { ToolsPage } from '../pages/ToolsPage';
import { ScorePage } from '../reader/ScorePage';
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
          { path: '/ferramentas', element: <ToolsPage /> },
        ],
      },
      { path: '/partitura/:fileId', element: <ScorePage /> },
      { path: '*', element: <Navigate to="/repertorio" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
