import { NavLink } from 'react-router-dom';

const navItems = [
  { to: '/', label: 'Início', icon: '🏠', exact: true },
  { to: '/fichas', label: 'Fichas', icon: '📋', exact: false },
  { to: '/historico', label: 'Histórico', icon: '📈', exact: false },
  { to: '/medidas', label: 'Medidas', icon: '📏', exact: false },
  { to: '/mais', label: 'Mais', icon: '☰', exact: false },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.exact}
          className={({ isActive }) => `bottom-nav__item${isActive ? ' bottom-nav__item--active' : ''}`}
        >
          <span className="bottom-nav__icon">{item.icon}</span>
          <span className="bottom-nav__label">{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
