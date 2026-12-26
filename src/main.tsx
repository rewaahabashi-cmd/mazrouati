import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/noto-sans-arabic/400.css';
import '@fontsource/noto-sans-arabic/500.css';
import '@fontsource/noto-sans-arabic/600.css';
import '@fontsource/aref-ruqaa/400.css';
import '@fontsource-variable/newsreader/index.css';
import './styles/site.css';
import { SiteApp } from './site/App.tsx';
import { useLocation } from './lib/router.ts';

// لوحة التحكم تُحمّل في حزمة منفصلة فلا تثقل صفحات الزوار
const AdminApp = lazy(() => import('./admin/AdminApp.tsx'));

function Root() {
  const { pathname } = useLocation();
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return <Suspense fallback={<div className="center-msg"><p>جارٍ فتح لوحة التحكم…</p></div>}><AdminApp /></Suspense>;
  }
  return <SiteApp />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
