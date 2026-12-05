import {WorkspaceAccess,WorkspaceSignOut} from './components/WorkspaceAccess';
import {ClientReviewPage} from './components/ClientReviewPage';
import {ConstructionPreferencesDialog} from './components/ConstructionPreferencesDialog';
import { useEffect, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { ServiceWorkspacePage } from './pages/ServiceWorkspacePage';
import { ThemeToggle } from './components/ThemeToggle';
import { ConsultationStudio } from './components/ConsultationStudio';
import { EZTakeoffLogo } from './components/EZTakeoffLogo';
import { WorkspaceIcon } from './components/WorkspaceIcon';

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

function LegacyStaffInvitationNotice(){
  useEffect(()=>{window.history.replaceState(window.history.state,'','/staff/invite');},[]);
  return <main className="workspace-login"><section><EZTakeoffLogo decorative wordmark/>
    <h1>Use your S&amp;S account</h1>
    <p>Earlier staff invitations used a separate account. That sign-in has been retired from EZTakeoff. Existing library records remain in the private archive for administrator-assisted recovery.</p>
    <Link className="primary-btn" to="/">Continue to EZTakeoff</Link>
  </section></main>;
}

export default function App() {
  const location=useLocation();
  const onSales=location.pathname.startsWith('/consultation');
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [menu,setMenu]=useState<'workspace'|'actions'|null>(null);
  const menuRef=useRef<HTMLDivElement>(null);
  const workspaceMenuTrigger=useRef<HTMLButtonElement>(null);
  const settingsMenuTrigger=useRef<HTMLButtonElement>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return window.localStorage.getItem('sns-workspace-theme') === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#faf9f6' : '#101617');
    window.localStorage.setItem('sns-workspace-theme', theme);
  }, [theme]);
  useEffect(() => {setMenu(null);}, [location.pathname]);
  useEffect(()=>{
    if(!menu)return;
    const dismiss=(event:Event)=>{
      const target=event.target;
      if(!(target instanceof Node)||menuRef.current?.contains(target)||
        workspaceMenuTrigger.current?.contains(target)||settingsMenuTrigger.current?.contains(target))return;
      setMenu(null);
    };
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('focusin',dismiss);
    return ()=>{
      document.removeEventListener('pointerdown',dismiss);
      document.removeEventListener('focusin',dismiss);
    };
  },[menu]);

  if(location.pathname==='/quote-review')return <ClientReviewPage estimator/>;
  if(location.pathname==='/review')return <ClientReviewPage/>;
  if(location.pathname==='/staff/invite')return <LegacyStaffInvitationNotice/>;
  return (
    <WorkspaceAccess><div className={'shell workspace-app'+(onSales?' shell--studio':'')}>
      <a href="#workspace-content" className="workspace-skip">Skip to workspace</a>
      <header className="workspace-header" onKeyDown={event=>{if(event.key==='Escape')setMenu(null);}}>
        <button ref={workspaceMenuTrigger} type="button" className="workspace-icon-button" aria-label="Workspace menu" aria-expanded={menu==='workspace'}
          onClick={()=>setMenu(current=>current==='workspace'?null:'workspace')}><WorkspaceIcon name="menu"/></button>
        <Link className="workspace-wordmark ez-brand-home" to="/" aria-label="EZTakeoff home">
          <EZTakeoffLogo decorative wordmark/>
        </Link>
        <button ref={settingsMenuTrigger} type="button" className="workspace-icon-button" aria-label="Workspace settings" aria-expanded={menu==='actions'}
          onClick={()=>setMenu(current=>current==='actions'?null:'actions')}><WorkspaceIcon name="more"/></button>
        {menu&&<div ref={menuRef} className={'workspace-header-menu workspace-header-menu--'+menu}>
          {menu==='workspace'&&<>
            <Link to="/consultation">Sales Consultation</Link>
            <Link to="/service/decks">Admin Takeoff</Link>
          </>}
          <button type="button" onClick={()=>{setMenu(null);setSettingsOpen(true);}}>Construction settings</button>
          <WorkspaceSignOut/><ThemeToggle theme={theme} onToggle={()=>{setTheme(current=>current==='light'?'dark':'light');setMenu(null);}}/>
        </div>}
      </header>

      {settingsOpen&&<ConstructionPreferencesDialog onClose={()=>setSettingsOpen(false)}/>}
      <main className="main-panel" id="workspace-content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<WorkspaceChooser/>} />
          <Route path="/staff/library" element={<ConsultationStudio/>} />
          <Route path="/consultation" element={<ConsultationStudio/>} />
          <Route path="/consultation/from-estimator/:estimatorDesignId" element={<ConsultationStudio/>} />
          <Route path="/consultation/:projectId" element={<ConsultationStudio/>} />
          <Route path="/service/:serviceSlug" element={<ServiceWorkspacePage />} />
        </Routes>
      </main>
    </div></WorkspaceAccess>
  );
}
