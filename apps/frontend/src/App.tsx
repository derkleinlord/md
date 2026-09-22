import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiJson } from './api/client';
import { AppShell } from './components/AppShell';
import { DemoDataProvider } from './contexts/DemoDataContext';

const LoginPage=lazy(()=>import('./pages/LoginPage').then(module=>({default:module.LoginPage})));

function AuthGate(){
  const session=useQuery({queryKey:['session'],queryFn:()=>apiJson<unknown>('/api/auth/me'),retry:false,enabled:!import.meta.env.DEV});
  if(import.meta.env.DEV)return <AppShell/>;
  if(session.isPending)return <div className="auth-loading"><span className="brand-mark"><img src="/witch-town-md-logo.png" alt="" /></span><p>Zugang wird geprüft …</p></div>;
  if(session.isError)return <Navigate to="/login" replace/>;
  return <AppShell/>;
}

export function App() {
  return (
    <DemoDataProvider>
      <Suspense fallback={<div className="auth-loading"><span className="brand-mark"><img src="/witch-town-md-logo.png" alt="" /></span></div>}><Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/*" element={<AuthGate />} />
      </Routes></Suspense>
    </DemoDataProvider>
  );
}
