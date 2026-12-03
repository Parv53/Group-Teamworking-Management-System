import { Routes, Route, Navigate } from 'react-router-dom'
import LoginPage from '@/features/auth/LoginPage.jsx'
import RegisterPage from '@/features/auth/RegisterPage.jsx'
import AssignmentListPage from '@/features/assignments/AssignmentListPage.jsx'
import CreateAssignmentPage from '@/features/assignments/CreateAssignmentPage.jsx'
import AssignmentRoomPage from '@/features/assignments/AssignmentRoomPage.jsx'
import SubmoduleChatPage from '@/features/submodules/SubmoduleChatPage.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/assignments" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/assignments" element={<AssignmentListPage />} />
      <Route path="/assignments/new" element={<CreateAssignmentPage />} />
      <Route path="/assignments/:assignmentId" element={<AssignmentRoomPage />} />
      <Route path="/assignments/:assignmentId/submodules/:submoduleId" element={<SubmoduleChatPage />} />
    </Routes>
  )
}
