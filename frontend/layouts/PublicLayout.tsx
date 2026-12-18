import React from 'react';
import { Outlet } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { Header } from '../components/Header';

export const PublicLayout: React.FC = () => (
  <>
    <Header />
    <Outlet />
    <Footer />
  </>
);
