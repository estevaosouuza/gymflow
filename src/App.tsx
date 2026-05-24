import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import { ActiveWorkoutProvider } from './contexts/ActiveWorkoutContext';
import { AppShell } from './components/layout/AppShell';
import { Dashboard } from './pages/Dashboard/Dashboard';
import { WorkoutPlansPage } from './pages/WorkoutPlansPage';
import { WorkoutRunnerPage } from './pages/WorkoutRunnerPage';
import { HistoryPage } from './pages/HistoryPage';
import { MeasurementsPage } from './pages/MeasurementsPage';
import { LibraryPage } from './pages/LibraryPage';
import { SettingsPage } from './pages/SettingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { MorePage } from './pages/MorePage';

function App() {
  return (
    <AppProvider>
      <ActiveWorkoutProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/fichas" element={<WorkoutPlansPage />} />
              <Route path="/historico" element={<HistoryPage />} />
              <Route path="/medidas" element={<MeasurementsPage />} />
              <Route path="/biblioteca" element={<LibraryPage />} />
              <Route path="/configuracoes" element={<SettingsPage />} />
              <Route path="/perfil" element={<ProfilePage />} />
              <Route path="/mais" element={<MorePage />} />
              <Route path="/executar/:planId/:dayId" element={<WorkoutRunnerPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ActiveWorkoutProvider>
    </AppProvider>
  );
}

export default App;
