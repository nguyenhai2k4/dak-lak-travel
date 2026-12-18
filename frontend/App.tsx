import React from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { DesignSystemDrawer } from './components/DesignSystemDrawer';
import { ToastNotification } from './components/ToastNotification';
import { AiChatPopup } from './features/ai/AiChatPopup';
import { FloatingBackpackFab } from './features/backpack/FloatingBackpackFab';
import { TripBackpackDrawer } from './features/backpack/TripBackpackDrawer';
import { EditorialModal } from './features/landing/EditorialModal';
import { ItineraryCanvasModal } from './features/planner/ItineraryCanvasModal';
import { useAppContext } from './hooks/useAppContext';
import { AdminLayout } from './layouts/AdminLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { BlogPostPage } from './pages/BlogPostPage';
import { HomePage } from './pages/HomePage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminPostEditorPage } from './pages/admin/AdminPostEditorPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AppProvider } from './stores/AppContext';

const GlobalOverlays: React.FC = () => {
  const { isSubmitted } = useAppContext();
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  return (
    <>
      {!isAdmin && <FloatingBackpackFab />}
      {!isAdmin && <TripBackpackDrawer />}
      {!isAdmin && isSubmitted && <ItineraryCanvasModal />}
      {!isAdmin && isSubmitted && <AiChatPopup />}
      <EditorialModal />
      <DesignSystemDrawer />
    </>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppProvider>
        <ToastNotification />
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
          </Route>
          <Route path="/blog/:slug" element={<BlogPostPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="posts/new" element={<AdminPostEditorPage />} />
            <Route path="posts/:id/edit" element={<AdminPostEditorPage />} />
            <Route path="users" element={<AdminUsersPage />} />
          </Route>
        </Routes>
        <GlobalOverlays />
      </AppProvider>
    </BrowserRouter>
  );
};

export default App;
