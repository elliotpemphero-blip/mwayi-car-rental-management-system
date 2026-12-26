import { NavLink } from 'react-router-dom';

import { appConfig } from '../../config/env';
import { adminNavigation, employeeNavigation, primaryNavigation } from '../../config/navigation';
import { useAuth } from '../../features/auth/useAuth';

export function Sidebar() {
  const { currentUser, logout } = useAuth();
  const isCustomer = currentUser?.role === 'CUSTOMER';
  const isEmployee = currentUser?.role === 'EMPLOYEE';
  const isAdmin = currentUser?.role === 'ADMIN';
  const items = isCustomer ? primaryNavigation : isEmployee ? employeeNavigation : isAdmin ? adminNavigation : primaryNavigation.slice(0, 1);
  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="brand">
        <span className="brand__mark" aria-hidden="true">M</span>
        <span><strong>{appConfig.appName}</strong><small>{appConfig.companyName}</small></span>
      </div>
      <nav className="sidebar__nav">
        {items.map((item) => (
          <NavLink
            className={({ isActive }) => `nav-item${isActive ? ' nav-item--active' : ''}`}
            end={item.path === '/dashboard'}
            key={item.path}
            to={item.path}
          >
            <span className="nav-item__icon" aria-hidden="true">{item.icon}</span><span className="nav-item__label">{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__footer">
        <span>{isCustomer ? 'Customer account' : 'Operations workspace'}</span>
        <button className="sidebar__logout" onClick={logout} type="button">Log out</button>
      </div>
    </aside>
  );
}
