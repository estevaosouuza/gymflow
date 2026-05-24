import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { ToastContainer } from '../common/Toast';
import { ActiveWorkoutFloatingCard } from './ActiveWorkoutFloatingCard';

const TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/fichas': 'Fichas de Treino',
  '/historico': 'Histórico',
  '/medidas': 'Medidas Corporais',
  '/biblioteca': 'Biblioteca de Exercícios',
  '/configuracoes': 'Configurações',
  '/perfil': 'Perfil',
  '/mais': 'Mais',
};

export function AppShell() {
  const location = useLocation();
  const title = TITLES[location.pathname] ?? 'Gym Flow';
  const isWorkoutRunner = location.pathname.startsWith('/executar/');

  return (
    <div className="app-shell">
      {!isWorkoutRunner && <Header title={title} />}
      <main className="app-main">
        <Outlet />
      </main>
      {!location.pathname.startsWith('/executar/') && <ActiveWorkoutFloatingCard />}
      <BottomNav />
      <ToastContainer />
    </div>
  );
}
