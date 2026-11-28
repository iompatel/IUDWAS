import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import { AppleButton } from '../components/ui/AppleButton';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();
  return <div className="min-h-[60vh] flex flex-col items-center justify-center text-center"><FileQuestion className="w-12 h-12 text-neutral-400" /><p className="text-sm font-mono text-apple-blue mt-5">404</p><h1 className="text-3xl font-bold text-neutral-900 dark:text-white mt-1">Page Not Found</h1><p className="text-sm text-neutral-500 mt-2">The requested IU-DWAS page does not exist.</p><AppleButton className="mt-6" onClick={() => navigate('/dashboard')}>Open Dashboard</AppleButton></div>;
};
