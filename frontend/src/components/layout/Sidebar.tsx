import { NavLink } from 'react-router-dom';

import { appConfig } from '../../config/env';
import { primaryNavigation } from '../../config/navigation';

export function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="brand">
        <span className="brand__mark" aria-hidden="true">M</span>
        <span><strong>{appConfig.appName}</strong><small>{appConfig.companyName}</small></span>
      </div>
      <nav className="sidebar__nav">
        {primaryNavigation.map((item) => (
          <NavLink
            className={({ isActive }) => `nav-item${isActive ? ' nav-item--active' : ''}`}
            end={item.path === '/'}
            key={item.path}
            to={item.path}
          >
            <span aria-hidden="true">{item.icon}</span>{item.label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__footer">Operations workspace</div>
    </aside>
  );
}
