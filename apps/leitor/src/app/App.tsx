import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { RepertoirePage } from '../pages/RepertoirePage';
import { SetlistsPage } from '../pages/SetlistsPage';
import { ToolsPage } from '../pages/ToolsPage';
import { ScorePage } from '../reader/ScorePage';
import { AppLayout } from './AppLayout';
import { useAndroidBackButton } from './useAndroidBackButton';

function Root() {
  useAndroidBackButton();
  return <Outlet />;
}

const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/repertorio', element: <RepertoirePage /> },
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
