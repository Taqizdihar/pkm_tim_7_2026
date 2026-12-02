import {createRoot} from 'react-dom/client';
import {lazy,Suspense} from 'react';
import CatalogApp from './CatalogApp.tsx';
import './index.css';
import './garden.css';
import './styles/responsive.css';
import './styles/pets.css';

const isAdmin = window.location.pathname.startsWith('/admin');
const AdminApp = lazy(()=>import('./admin/AdminApp.tsx'));

createRoot(document.getElementById('root')!).render(isAdmin
  ? <Suspense fallback={<main className="admin-loading"><p role="status">Memeriksa sesi…</p></main>}><AdminApp/></Suspense>
  : <CatalogApp/>);
