import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { AppleCard } from '../components/ui/AppleCard';
import { AppleButton } from '../components/ui/AppleButton';

export const UnauthorizedPage: React.FC = () => {
  const navigate = useNavigate();
  return <div className="min-h-[60vh] flex items-center justify-center"><AppleCard className="max-w-md p-8 text-center"><div className="w-14 h-14 rounded-3xl bg-apple-red/10 text-apple-red flex items-center justify-center mx-auto"><LockKeyhole className="w-7 h-7" /></div><h1 className="text-2xl font-bold text-neutral-900 dark:text-white mt-5">Access Restricted</h1><p className="text-sm text-neutral-600 dark:text-neutral-300 mt-2">Your account role or department scope does not permit access to this page.</p><AppleButton className="mt-6" onClick={() => navigate('/dashboard')}>Return to Dashboard</AppleButton></AppleCard></div>;
};
