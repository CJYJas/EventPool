import React from 'react';
import { useApp } from '../context/AppContext';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

interface LayoutProps {
  children: React.ReactNode;
  toastMessage?: string | null;
}

export const Layout: React.FC<LayoutProps> = ({ children, toastMessage }) => {
  const { dataMode, liveDataAvailable } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F2] text-[#1F3626]">
      <Navbar />
      {dataMode === 'demo' ? (
        <div
          role="status"
          className="bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-950"
        >
          Demo mode · Sample data and changes are stored only in this browser. Live data is untouched.
        </div>
      ) : liveDataAvailable === false ? (
        <div
          role="status"
          className="bg-[#FDF2F2] px-4 py-2 text-center text-xs font-medium text-[#8C2220]"
        >
          Live mode · Could not load server data. Demo data has not been substituted.
        </div>
      ) : null}
      <main className="flex-1">{children}</main>
      <Footer />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-2xl bg-[#1F3626] text-white text-xs font-medium shadow-lg border border-[#3B5B44]"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
