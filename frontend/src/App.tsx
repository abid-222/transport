import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from './components/AppShell'
import { ToastProvider } from './components/Toast'
import { AuthProvider, useAuth } from './lib/auth'
import { getDefaultRouteForUser } from './lib/routing'
import { AccountsPage } from './pages/AccountsPage'
import { AdminUsersPage } from './pages/AdminUsersPage'
import { BookingManagePage } from './pages/BookingManagePage'
import { BookingPage } from './pages/BookingPage'
import { CheckerPage } from './pages/CheckerPage'
import { ComplaintsPage } from './pages/ComplaintsPage'
import { CounterShiftPage } from './pages/CounterShiftPage'
import { DashboardPage } from './pages/DashboardPage'
import { DispatchPage } from './pages/DispatchPage'
import { FleetBusesPage } from './pages/FleetBusesPage'
import { FleetBusTypesPage } from './pages/FleetBusTypesPage'
import { FleetCrewPage } from './pages/FleetCrewPage'
import { IncidentsPage } from './pages/IncidentsPage'
import { LinemanPage } from './pages/LinemanPage'
import { LoginPage } from './pages/LoginPage'
import { LostAndFoundPage } from './pages/LostAndFoundPage'
import { MasterFaresPage } from './pages/MasterFaresPage'
import { MasterRoutesPage } from './pages/MasterRoutesPage'
import { MasterTerminalsPage } from './pages/MasterTerminalsPage'
import { ParcelsPage } from './pages/ParcelsPage'
import { SchedulesPage } from './pages/SchedulesPage'
import { SupervisorPage } from './pages/SupervisorPage'
import { TicketPrintPage } from './pages/TicketPrintPage'
import { WorkshopPage } from './pages/WorkshopPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000 },
  },
})

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-600 text-sm">
        Loading session...
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RoleHomeRedirect() {
  const { user } = useAuth()
  return <Navigate to={getDefaultRouteForUser(user)} replace />
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<RoleHomeRedirect />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="booking" element={<BookingPage />} />
              <Route path="booking/ticket/:pnr" element={<TicketPrintPage />} />
              <Route path="booking/manage" element={<BookingManagePage />} />
              <Route path="counter/shift" element={<CounterShiftPage />} />
              <Route path="schedules" element={<SchedulesPage />} />
              <Route path="dispatch" element={<DispatchPage />} />
              <Route path="ops/lineman" element={<LinemanPage />} />
              <Route path="ops/supervisor" element={<SupervisorPage />} />
              <Route path="ops/checker" element={<CheckerPage />} />
              <Route path="incidents" element={<IncidentsPage />} />
              <Route path="parcels" element={<ParcelsPage />} />
              <Route path="complaints" element={<ComplaintsPage />} />
              <Route path="lost-and-found" element={<LostAndFoundPage />} />
              <Route path="workshop" element={<WorkshopPage />} />
              <Route path="accounts" element={<AccountsPage />} />
              <Route path="master/terminals" element={<MasterTerminalsPage />} />
              <Route path="master/routes" element={<MasterRoutesPage />} />
              <Route path="master/fares" element={<MasterFaresPage />} />
              <Route path="fleet/bus-types" element={<FleetBusTypesPage />} />
              <Route path="fleet/buses" element={<FleetBusesPage />} />
              <Route path="fleet/crew" element={<FleetCrewPage />} />
              <Route path="admin/users" element={<AdminUsersPage />} />
            </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}

export default App
