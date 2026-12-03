import {ClientReviewPage} from './components/ClientReviewPage';
import {StaffInvitation} from './components/StaffInvitation';
import {ConstructionPreferencesDialog} from './components/ConstructionPreferencesDialog';
import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ServiceWorkspacePage } from './pages/ServiceWorkspacePage';
import { SERVICES } from './data/services';
import { ThemeToggle } from './components/ThemeToggle';
import { ConsultationStudio } from './components/ConsultationStudio';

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
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = window.localStorage.getItem('sns-theme');
    return stored === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('sns-theme', theme);
  }, [theme]);

  if(location.pathname==='/review')return <ClientReviewPage/>;
  if(location.pathname==='/staff/invite')return <StaffInvitation/>;
  return (
    <div className={'shell shell-top-tabs'+(onSales?' shell--studio':'')}>
      <a href="#workspace-content" className="workspace-skip">Skip to workspace</a>
      <header className="topbar">
        <div className="brand-card brand-panel topbar-brand">
          <div className="brand-logo-wrap">
            <img src="/ss-logo.png" alt="S&S Design Build" className="brand-logo" />
          </div>
          <div className="topbar-copy">
            <p className="eyebrow">EZTakeoff · Design & Takeoff</p>
            <h1>S&amp;S Design Build</h1>
          </div>
          <div className="topbar-mode-actions">
            <button type="button" className="ghost-btn small-btn" onClick={()=>setSettingsOpen(true)}>Construction settings</button>
            {!onHome&&<Link to="/" className="ghost-btn small-btn">Change workspace</Link>}
            <ThemeToggle theme={theme} onToggle={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} />
          </div>
        </div>
      </header>

      {!onSales&&!onHome&&<div className="tabs-sticky-wrap">
        <nav className="nav-group nav-tabs">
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
