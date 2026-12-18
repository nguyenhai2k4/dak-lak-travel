import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { DesignSystemDrawer } from './components/DesignSystemDrawer';
import { ToastNotification } from './components/ToastNotification';
import { EditorialModal } from './features/landing/EditorialModal';
import { AdminLayout } from './layouts/AdminLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { BlogPostPage } from './pages/BlogPostPage';
import { HomePage } from './pages/HomePage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminPostEditorPage } from './pages/admin/AdminPostEditorPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AppProvider } from './stores/AppContext';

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
        <EditorialModal />
        <DesignSystemDrawer />
      </AppProvider>
    </BrowserRouter>
  );
};

export default App;
