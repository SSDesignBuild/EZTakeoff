import {ClientReviewPage} from './components/ClientReviewPage';
import {StaffInvitation} from './components/StaffInvitation';
import {ConstructionPreferencesDialog} from './components/ConstructionPreferencesDialog';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ServiceWorkspacePage } from './pages/ServiceWorkspacePage';
import { SERVICES } from './data/services';
import { ThemeToggle } from './components/ThemeToggle';
import { ConsultationStudio } from './components/ConsultationStudio';
import { EZTakeoffLogo } from './components/EZTakeoffLogo';

function WorkspaceChooser(){
  return <div className="workspace-chooser">
    <h2>Choose your workspace</h2>
    <div className="workspace-choice-grid">
      <Link className="workspace-choice sales-choice" to="/consultation">
        <strong>Sales Consultation</strong>
        <span>Design with your client. Draw the layout, compare finishes and walk through the project in 3D.</span>
        <b>Open the design studio <span aria-hidden="true">→</span></b>
      </Link>
      <Link className="workspace-choice" to="/service/decks">
        <strong>Admin Takeoff</strong>
        <span>Prepare measured drawings, cut lists and supplier orders for your crew.</span>
        <b>Open takeoff <span aria-hidden="true">→</span></b>
      </Link>
    </div>
  </div>;
}

export default function App() {
  const location=useLocation();
  const onSales=location.pathname.startsWith('/consultation');
  const onHome=location.pathname==='/';
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  const serviceTabs=useRef<HTMLElement>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = window.localStorage.getItem('sns-theme');
    return stored === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('sns-theme', theme);
  }, [theme]);
  useEffect(() => {
    const nav=serviceTabs.current;
    const active=nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if(nav&&active&&nav.scrollWidth>nav.clientWidth){
      nav.scrollLeft+=active.getBoundingClientRect().left-nav.getBoundingClientRect().left-
        (nav.clientWidth-active.offsetWidth)/2;
    }
  }, [location.pathname]);

  if(location.pathname==='/review')return <ClientReviewPage/>;
  if(location.pathname==='/staff/invite')return <StaffInvitation/>;
  return (
    <div className={'shell shell-top-tabs'+(onSales?' shell--studio':'')}>
      <a href="#workspace-content" className="workspace-skip">Skip to workspace</a>
      <header className="topbar">
        <div className="brand-card brand-panel topbar-brand">
          <Link className="ez-brand-home" to="/" aria-label="EZTakeoff home">
            <EZTakeoffLogo decorative />
          </Link>
          <div className="topbar-copy">
            <p className="eyebrow">EZTakeoff · Design & Takeoff</p>
            <h1>S&amp;S Design Build</h1>
          </div>
          <button type="button" className="workspace-menu-trigger" aria-label="Workspace menu" aria-expanded={menuOpen}
            aria-controls="workspace-actions" onClick={()=>setMenuOpen(open=>!open)}>⋯</button>
          <div className="topbar-mode-actions" id="workspace-actions" data-open={menuOpen}>
            <button type="button" className="ghost-btn small-btn" onClick={()=>{setMenuOpen(false);setSettingsOpen(true);}}>Construction settings</button>
            {!onHome&&<Link to="/" className="ghost-btn small-btn" onClick={()=>setMenuOpen(false)}>Change workspace</Link>}
            <ThemeToggle theme={theme} onToggle={() => {
              setTheme((current) => current === 'light' ? 'dark' : 'light');setMenuOpen(false);
            }} />
          </div>
        </div>
      </header>

      {!onSales&&!onHome&&<div className="tabs-sticky-wrap">
        <nav className="nav-group nav-tabs" ref={serviceTabs} aria-label="Takeoff services">
          {SERVICES.map((service) => (
            <NavLink
              key={service.slug}
              to={`/service/${service.slug}`}
              className={({ isActive }) => (isActive ? 'nav-link active nav-tab' : 'nav-link nav-tab')}
            >
              {service.label}
            </NavLink>
          ))}
        </nav>
      </div>}

      {settingsOpen&&<ConstructionPreferencesDialog onClose={()=>setSettingsOpen(false)}/>}
      <main className="main-panel" id="workspace-content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<WorkspaceChooser/>} />
          <Route path="/consultation" element={<ConsultationStudio/>} />
          <Route path="/consultation/from-estimator/:estimatorDesignId" element={<ConsultationStudio/>} />
          <Route path="/consultation/:projectId" element={<ConsultationStudio/>} />
          <Route path="/service/:serviceSlug" element={<ServiceWorkspacePage />} />
        </Routes>
      </main>
    </div>
  );
}
