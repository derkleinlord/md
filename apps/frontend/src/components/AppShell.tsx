import { Bell, CalendarDays, ChevronDown, ClipboardList, FileText, LayoutDashboard, Menu, Settings, Shield, UsersRound, X } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';

const AdminPage=lazy(()=>import('../pages/AdminPage').then(module=>({default:module.AdminPage})));
const AuditPage=lazy(()=>import('../pages/AuditPage').then(module=>({default:module.AuditPage})));
const CalendarPage=lazy(()=>import('../pages/CalendarPage').then(module=>({default:module.CalendarPage})));
const DashboardPage=lazy(()=>import('../pages/DashboardPage').then(module=>({default:module.DashboardPage})));
const DocumentsPage=lazy(()=>import('../pages/DocumentsPage').then(module=>({default:module.DocumentsPage})));
const EmployeesPage=lazy(()=>import('../pages/EmployeesPage').then(module=>({default:module.EmployeesPage})));

const navItems = [
  { to: '/', label: 'Dienstblatt', icon: LayoutDashboard },
  { to: '/mitarbeitende', label: 'Mitarbeitende', icon: UsersRound },
  { to: '/dokumente', label: 'Dokumente', icon: FileText },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays },
  { to: '/protokoll', label: 'Protokoll', icon: ClipboardList },
];

const labels: Record<string, string> = {
  '/': 'Dienstblatt', '/mitarbeitende': 'Mitarbeitende', '/dokumente': 'Dokumente',
  '/kalender': 'Kalender', '/protokoll': 'Protokoll', '/administration': 'Administration',
};

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <aside className={`sidebar ${open ? 'is-open' : ''}`}>
    <div className="brand">
      <div className="brand-mark"><img src="/witch-town-md-logo.png" alt="" /></div>
      <div><strong>Witch Town</strong><span>Medical Department</span></div>
      <button className="sidebar-close" onClick={onClose} aria-label="Navigation schließen"><X /></button>
    </div>
    <nav>
      <span className="nav-label">EINSATZZENTRALE</span>
      {navItems.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={onClose}>{({ isActive }) => <><Icon size={19} /><span>{label}</span>{isActive && <i />}</>}</NavLink>)}
      <span className="nav-label">VERWALTUNG</span>
      <NavLink to="/administration" onClick={onClose}>{({ isActive }) => <><Shield size={19} /><span>Freigaben</span>{isActive && <i />}</>}</NavLink>
      <NavLink to="/administration" onClick={onClose}><Settings size={19} /><span>Administration</span></NavLink>
    </nav>
    <div className="profile"><span className="avatar purple">MD</span><div><strong>Max Drake</strong><span>Deputy Chief</span></div><ChevronDown size={16} /></div>
  </aside>;
}

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [duty, setDuty] = useState(true);
  const location = useLocation();
  return <div className="app-shell">
    <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    {sidebarOpen && <button className="backdrop" onClick={() => setSidebarOpen(false)} aria-label="Navigation schließen" />}
    <main>
      <header className="topbar">
        <button className="menu-button" onClick={() => setSidebarOpen(true)} aria-label="Navigation öffnen"><Menu /></button>
        <div className="breadcrumbs"><span>Medical Department</span><b>/</b><strong>{labels[location.pathname] ?? 'Dienstblatt'}</strong></div>
        <div className="top-actions">
          <button className="notification" aria-label="3 neue Benachrichtigungen"><Bell size={19} /><i>3</i></button>
          <button className={`duty-toggle ${duty ? 'on' : ''}`} onClick={() => setDuty(!duty)}><i />{duty ? 'Im Dienst' : 'Außer Dienst'}</button>
        </div>
      </header>
      <Suspense fallback={<div className="route-loading">Bereich wird geladen …</div>}><Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/mitarbeitende" element={<EmployeesPage />} />
        <Route path="/dokumente" element={<DocumentsPage />} />
        <Route path="/kalender" element={<CalendarPage />} />
        <Route path="/protokoll" element={<AuditPage />} />
        <Route path="/administration" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
    </main>
  </div>;
}
