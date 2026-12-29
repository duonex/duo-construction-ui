import { lazy, Suspense } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api';
import { isAdmin } from '@/lib/access';
import { canAccess } from '@/lib/nav';
import DashboardLayout from '@/components/DashboardLayout';
import LoginPage from '@/pages/LoginPage';
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const RolesPermissionsPage = lazy(() => import('@/pages/settings/RolesPermissionsPage'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const MastersPage = lazy(() => import('@/pages/masters/MastersPage'));
const RolesPage = lazy(() => import('@/pages/masters/RolesPage'));
const ProjectsPage = lazy(() => import('@/pages/projects/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('@/pages/projects/ProjectDetailPage'));
const QuotationsPage = lazy(() => import('@/pages/projects/QuotationsPage'));
const ExtraWorksPage = lazy(() => import('@/pages/projects/ExtraWorksPage'));
const TasksPage = lazy(() => import('@/pages/tasks/TasksPage'));
const MaterialsPage = lazy(() => import('@/pages/inventory/MaterialsPage'));
const MaterialRequestsPage = lazy(() => import('@/pages/inventory/MaterialRequestsPage'));
const ToolsPage = lazy(() => import('@/pages/inventory/ToolsPage'));
const ToolRequestsPage = lazy(() => import('@/pages/inventory/ToolRequestsPage'));
const ToolRentalsPage = lazy(() => import('@/pages/inventory/ToolRentalsPage'));
const MyAttendancePage = lazy(() => import('@/pages/hr/MyAttendancePage'));
const CompanyAttendancePage = lazy(() => import('@/pages/hr/CompanyAttendancePage'));
const AttendanceRulesPage = lazy(() => import('@/pages/hr/AttendanceRulesPage'));
const PayrollPage = lazy(() => import('@/pages/hr/PayrollPage'));
const AdvancesPage = lazy(() => import('@/pages/hr/AdvancesPage'));
const PurchasesPage = lazy(() => import('@/pages/accounts/PurchasesPage'));
const InvoicesPage = lazy(() => import('@/pages/accounts/InvoicesPage'));
import { DialogHost } from '@/components/erp/dialogs';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      // Don't retry permission / validation errors.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

const FullScreenSpinner = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="spinner" />
  </div>
);

const PageSpinner = () => (
  <div className="flex items-center justify-center py-24">
    <div className="spinner" />
  </div>
);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <FullScreenSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (!canAccess(user, location.pathname)) return <Navigate to="/" replace />;
  return (
    <DashboardLayout>
      <Suspense fallback={<PageSpinner />}>{children}</Suspense>
    </DashboardLayout>
  );
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <FullScreenSpinner />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AttendanceRedirect() {
  const { user } = useAuth();
  return <Navigate to={isAdmin(user) ? '/attendance/company' : '/attendance/my'} replace />;
}

const routes: [string, JSX.Element][] = [
  ['/', <DashboardPage />],
  // Module 1 — user masters
  ['/masters/roles', <RolesPage />],
  ['/masters/:type', <MastersPage />],
  // Module 2 — project management
  ['/projects', <ProjectsPage />],
  ['/projects/:id', <ProjectDetailPage />],
  ['/quotations', <QuotationsPage />],
  ['/extra-works', <ExtraWorksPage />],
  // Module 3 — task management
  ['/tasks', <TasksPage />],
  // Module 4 — materials & tools
  ['/materials', <MaterialsPage />],
  ['/material-requests', <MaterialRequestsPage />],
  ['/tools', <ToolsPage />],
  ['/tool-requests', <ToolRequestsPage />],
  ['/tool-rentals', <ToolRentalsPage />],
  // Module 5 — HR & payroll
  ['/attendance', <AttendanceRedirect />],
  ['/attendance/my', <MyAttendancePage />],
  ['/attendance/company', <CompanyAttendancePage />],
  ['/attendance/rules', <AttendanceRulesPage />],
  ['/payroll', <PayrollPage />],
  ['/advances', <AdvancesPage />],
  // Module 6 — accounts
  ['/purchases', <PurchasesPage />],
  ['/invoices', <InvoicesPage />],
  ['/settings', <SettingsPage />],
  ['/settings/roles-permissions', <RolesPermissionsPage />],
];

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        }
      />
      {routes.map(([path, element]) => (
        <Route key={path} path={path} element={<ProtectedRoute>{element}</ProtectedRoute>} />
      ))}
      <Route
        path="*"
        element={
          <Suspense fallback={<FullScreenSpinner />}>
            <NotFound />
          </Suspense>
        }
      />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner richColors position="top-right" />
      <DialogHost />
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
