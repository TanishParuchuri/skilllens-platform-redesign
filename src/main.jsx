import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/inter'
import './index.css'
import Layout from './components/Layout'
import Home from './pages/Home'
import { Platform, Audience, About, Auth } from './pages/Inner'

const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/platform', element: <Platform /> },
      { path: '/students', element: <Audience k="students" /> },
      { path: '/institutions', element: <Audience k="institutions" /> },
      { path: '/recruiters', element: <Audience k="recruiters" /> },
      { path: '/about', element: <About /> },
      { path: '/login', element: <Auth mode="login" /> },
      { path: '/get-started', element: <Auth mode="signup" /> },
      { path: '*', element: <Home /> },
    ],
  },
])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  </StrictMode>,
)
