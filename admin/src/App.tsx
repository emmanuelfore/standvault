import { lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import Login from './pages/Login';
import LandingPage from './pages/LandingPage';
import Signup from './pages/Signup';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RoleRoute } from './components/RoleRoute';

import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import SetPassword from './pages/SetPassword';

const BuyerList = lazy(() => import('./pages/BuyerList'));
const BuyerProfile = lazy(() => import('./pages/BuyerProfile'));
const Payments = lazy(() => import('./pages/Payments'));
const AdditionalFees = lazy(() => import('./pages/AdditionalFees'));
const PopQueue = lazy(() => import('./pages/PopQueue'));
const StandManagement = lazy(() => import('./pages/StandManagement'));
const ProjectManagement = lazy(() => import('./pages/ProjectManagement'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));
const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const OwnerDashboard = lazy(() => import('./pages/OwnerDashboard'));
const MigrationImports = lazy(() => import('./pages/MigrationImports'));
const BuyerAccounts = lazy(() => import('./pages/BuyerAccounts'));
const PurchaserPayments = lazy(() => import('./pages/PurchaserPayments'));
const PurchaserPaymentPlan = lazy(() => import('./pages/PurchaserPaymentPlan'));
const PurchaserFees = lazy(() => import('./pages/PurchaserFees'));
const PurchaserDocuments = lazy(() => import('./pages/PurchaserDocuments'));
const PurchaserAnnouncements = lazy(() => import('./pages/PurchaserAnnouncements'));
const PurchaserPopUpload = lazy(() => import('./pages/PurchaserPopUpload'));
const ManageAnnouncements = lazy(() => import('./pages/ManageAnnouncements'));
const HomeRoute = lazy(() => import('./components/HomeRoute'));

function App() {
  if (window.location.pathname === '/') return <LandingPage />;

  return (
    <Router basename="/admin">
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/set-password" element={<SetPassword />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/app" element={<HomeRoute />} />

            <Route element={<RoleRoute allowedRoles={['SYSTEM_ADMIN']} />}>
              <Route path="/owner" element={<OwnerDashboard />} />
              <Route path="/settings/admin-users" element={<AdminUsers />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={['SYSTEM_ADMIN', 'PROJECT_ADMIN']} />}>
              <Route path="/buyers" element={<BuyerList />} />
              <Route path="/buyers/:id" element={<BuyerProfile />} />
              <Route path="/buyer-accounts" element={<BuyerAccounts />} />
              <Route path="/payments" element={<Payments />} />
              <Route path="/additional-fees" element={<AdditionalFees />} />
              <Route path="/pop-queue" element={<PopQueue />} />
              <Route path="/stands" element={<StandManagement />} />
              <Route path="/projects" element={<ProjectManagement />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/migration" element={<MigrationImports />} />
              <Route path="/announcements" element={<ManageAnnouncements />} />
              <Route path="/settings" element={<Settings />} />
            </Route>

            <Route element={<RoleRoute allowedRoles={['BUYER']} />}>
              <Route path="/account/payments" element={<PurchaserPayments />} />
              <Route path="/account/payment-plan" element={<PurchaserPaymentPlan />} />
              <Route path="/account/fees" element={<PurchaserFees />} />
              <Route path="/account/documents" element={<PurchaserDocuments />} />
              <Route path="/account/updates" element={<PurchaserAnnouncements />} />
              <Route path="/account/proof-of-payment" element={<PurchaserPopUpload />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
