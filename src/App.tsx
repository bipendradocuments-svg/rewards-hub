import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { MembershipModal } from './components/MembershipModal';
import { TransactionModal } from './components/TransactionModal';
import { VoucherModal } from './components/VoucherModal';
import { RewardsProvider } from './context/RewardsContext';
import { ActivityPage } from './pages/ActivityPage';
import { AssistantPage } from './pages/AssistantPage';
import { FamilyPage } from './pages/FamilyPage';
import { HomePage } from './pages/HomePage';
import { MembershipDetailPage } from './pages/MembershipDetailPage';
import { MembershipsPage } from './pages/MembershipsPage';
import { RemindersPage } from './pages/RemindersPage';
import { SettingsPage } from './pages/SettingsPage';
import { SyncCentrePage } from './pages/SyncCentrePage';
import { ValuationPage } from './pages/ValuationPage';
import { VouchersPage } from './pages/VouchersPage';

export function App() {
  return (
    <HashRouter>
      <RewardsProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/memberships" element={<MembershipsPage />} />
            <Route path="/memberships/:id" element={<MembershipDetailPage />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/reminders" element={<RemindersPage />} />
            <Route path="/vouchers" element={<VouchersPage />} />
            <Route path="/valuation" element={<ValuationPage />} />
            <Route path="/family" element={<FamilyPage />} />
            <Route path="/sync" element={<SyncCentrePage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>

        {/* Global Interactive Modals */}
        <MembershipModal />
        <TransactionModal />
        <VoucherModal />
      </RewardsProvider>
    </HashRouter>
  );
}

export default App;
