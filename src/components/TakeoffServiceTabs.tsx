import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { SERVICES } from '../data/services';

export function TakeoffServiceTabs() {
  const { pathname } = useLocation();
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabs.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active && nav.scrollWidth > nav.clientWidth) {
      nav.scrollLeft += active.getBoundingClientRect().left - nav.getBoundingClientRect().left -
        (nav.clientWidth - active.offsetWidth) / 2;
    }
  }, [pathname]);
  return <nav className="workspace-tabs takeoff-service-tabs" ref={tabs} aria-label="Takeoff services">
    {SERVICES.map(service => <NavLink key={service.slug} to={'/service/' + service.slug}>{service.label}</NavLink>)}
  </nav>;
}
