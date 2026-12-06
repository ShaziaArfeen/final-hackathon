import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { CustomerDashboard } from './pages/CustomerDashboard.jsx';
import { ProviderDashboard } from './pages/ProviderDashboard.jsx';
import { AdminDashboard } from './pages/AdminDashboard.jsx';
import { BookingDetailPage } from './pages/BookingDetailPage.jsx';
import { ReceiptPage } from './pages/ReceiptPage.jsx';
import { PublicTrackingPage } from './pages/PublicTrackingPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <div className="min-h-screen flex flex-col bg-slate-50">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/track" element={<PublicTrackingPage />} />
                <Route path="/track/:trackingNumber" element={<PublicTrackingPage />} />

                <Route
                  path="/customer"
                  element={
                    <ProtectedRoute roles={['Customer']}>
                      <CustomerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/provider"
                  element={
                    <ProtectedRoute roles={['Provider']}>
                      <ProviderDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute roles={['Admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bookings/:id"
                  element={
                    <ProtectedRoute roles={['Customer', 'Provider', 'Admin']}>
                      <BookingDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bookings/:id/receipt"
                  element={
                    <ProtectedRoute roles={['Customer', 'Provider', 'Admin']}>
                      <ReceiptPage />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </main>
          </div>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
