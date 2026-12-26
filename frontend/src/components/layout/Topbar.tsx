import { useAuth } from '../../features/auth/useAuth';

export function Topbar() {
  const { currentUser, logout } = useAuth();
  const customerName = [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(' ')
    || currentUser?.username;
  return (
    <header className="topbar">
      <div><p className="eyebrow">Mwayi Car Rentals</p><h1>{currentUser?.role === 'CUSTOMER' ? 'Your rental account' : 'Management workspace'}</h1></div>
      <div className="topbar__user"><span className="topbar__avatar" aria-hidden="true">{(customerName || 'M').slice(0, 1).toUpperCase()}</span><span>{customerName}</span><button className="topbar__logout" onClick={logout} type="button">Log out</button></div>
    </header>
  );
}
