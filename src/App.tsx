import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import PageLoader from './components/PageLoader'
import ProtectedRoute from './components/ProtectedRoute'

const PublicLayout = lazy(() => import('./layouts/PublicLayout'))
const DashboardLayout = lazy(() => import('./layouts/DashboardLayout'))

const Login = lazy(() => import('./pages/auth/Login'))
const Register = lazy(() => import('./pages/auth/Register'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'))
const NotFound = lazy(() => import('./pages/NotFound'))
// TEMPORARY: replaced page by page in later sessions.
const Placeholder = lazy(() => import('./pages/Placeholder'))

const Home = lazy(() => import('./pages/Home'))
const About = lazy(() => import('./pages/About'))
const Contact = lazy(() => import('./pages/Contact'))
const Departments = lazy(() => import('./pages/Departments'))
const DepartmentDetail = lazy(() => import('./pages/DepartmentDetail'))
const SemesterSubjects = lazy(() => import('./pages/SemesterSubjects'))
const SubjectDetail = lazy(() => import('./pages/SubjectDetail'))
const BrowseResources = lazy(() => import('./pages/BrowseResources'))
const ResourceView = lazy(() => import('./pages/ResourceView'))

const StudentDashboard = lazy(() => import('./pages/student/Dashboard'))
const Profile = lazy(() => import('./pages/student/Profile'))
const Practice = lazy(() => import('./pages/student/Practice'))
const Bookmarks = lazy(() => import('./pages/student/Bookmarks'))
const RecentlyViewed = lazy(() => import('./pages/student/RecentlyViewed'))

const ContributorDashboard = lazy(() => import('./pages/contributor/Dashboard'))
const UploadResource = lazy(() => import('./pages/contributor/UploadResource'))
const MySubmissions = lazy(() => import('./pages/contributor/MySubmissions'))
const SubmissionDetail = lazy(() => import('./pages/contributor/SubmissionDetail'))

const AdminDepartments = lazy(() => import('./pages/admin/Departments'))
const AdminRegulations = lazy(() => import('./pages/admin/Regulations'))
const AdminSemesters = lazy(() => import('./pages/admin/Semesters'))
const AdminSubjects = lazy(() => import('./pages/admin/Subjects'))
const AdminUnits = lazy(() => import('./pages/admin/Units'))
const AdminPendingApprovals = lazy(() => import('./pages/admin/PendingApprovals'))
const AdminResources = lazy(() => import('./pages/admin/Resources'))
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'))
const AdminUsers = lazy(() => import('./pages/admin/Users'))
const AdminAiUsage = lazy(() => import('./pages/admin/AiUsage'))
const AdminSettings = lazy(() => import('./pages/admin/Settings'))

const STUDENT = ['student', 'contributor', 'admin'] as const
const CONTRIBUTOR = ['contributor', 'admin'] as const
const ADMIN = ['admin'] as const

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public pages */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/departments" element={<Departments />} />
          <Route path="/departments/:departmentId" element={<DepartmentDetail />} />
          <Route path="/semesters/:semesterId/subjects" element={<SemesterSubjects />} />
          <Route path="/subjects/:subjectId" element={<SubjectDetail />} />
          <Route path="/browse" element={<BrowseResources />} />
          <Route path="/resource/:id" element={<ResourceView />} />
        </Route>

        {/* Auth (standalone screens) */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Signed-in area */}
        <Route element={<ProtectedRoute allow={STUDENT} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<StudentDashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/bookmarks" element={<Bookmarks />} />
            <Route path="/recent" element={<RecentlyViewed />} />
            <Route path="/my-reports" element={<Placeholder title="My reports" session={14} />} />

            <Route element={<ProtectedRoute allow={CONTRIBUTOR} />}>
              <Route path="/contributor" element={<ContributorDashboard />} />
              <Route path="/contributor/upload" element={<UploadResource />} />
              <Route path="/contributor/submissions" element={<MySubmissions />} />
              <Route path="/contributor/submissions/:id" element={<SubmissionDetail />} />
            </Route>

            <Route element={<ProtectedRoute allow={ADMIN} />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/departments" element={<AdminDepartments />} />
              <Route path="/admin/regulations" element={<AdminRegulations />} />
              <Route path="/admin/semesters" element={<AdminSemesters />} />
              <Route path="/admin/subjects" element={<AdminSubjects />} />
              <Route path="/admin/units" element={<AdminUnits />} />
              <Route path="/admin/approvals" element={<AdminPendingApprovals />} />
              <Route path="/admin/resources" element={<AdminResources />} />
              <Route path="/admin/reports" element={<Placeholder title="Reports" session={14} />} />
              <Route path="/admin/users" element={<AdminUsers />} />
              <Route path="/admin/ai-usage" element={<AdminAiUsage />} />
              <Route path="/admin/settings" element={<AdminSettings />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
