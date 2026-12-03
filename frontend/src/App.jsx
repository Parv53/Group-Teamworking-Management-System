import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/shared/AuthContext.jsx'
import ProtectedRoute from '@/shared/ProtectedRoute.jsx'
import LoginPage from '@/features/auth/LoginPage.jsx'
import RegisterPage from '@/features/auth/RegisterPage.jsx'
import AssignmentListPage from '@/features/assignments/AssignmentListPage.jsx'
import CreateAssignmentPage from '@/features/assignments/CreateAssignmentPage.jsx'
import AssignmentRoomPage from '@/features/assignments/AssignmentRoomPage.jsx'
import SubmoduleChatPage from '@/features/submodules/SubmoduleChatPage.jsx'
import NotificationsPage from '@/features/notifications/NotificationsPage.jsx'
import ProfilePage from '@/features/profile/ProfilePage.jsx'

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/assignments" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/assignments"
          element={
            <ProtectedRoute>
              <AssignmentListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/new"
          element={
            <ProtectedRoute>
              <CreateAssignmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/:assignmentId"
          element={
            <ProtectedRoute>
              <AssignmentRoomPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments/:assignmentId/submodules/:submoduleId"
          element={
            <ProtectedRoute>
              <SubmoduleChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </AuthProvider>
  )
}
