import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { signOut } from 'firebase/auth'; // Добавили импорт
import { auth } from './firebase';       // Добавили импорт
import { AuthProvider, useAuth } from './AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';

function ProtectedRoute({ children }) {
  const { user, userData } = useAuth();
  
  if (!user) return <Navigate to="/login" />;
  
  // Если вошел не руководитель — показываем заглушку с кнопкой выхода
  if (userData?.role !== 'manager') {
    return (
      <div style={{ textAlign: 'center', marginTop: '50px', fontFamily: 'sans-serif' }}>
        <h2 style={{ color: 'red' }}>Доступ запрещен</h2>
        <p>Вы вошли как <b>{userData?.fio || user.email}</b>, но у вас нет прав руководителя.</p>
        <button 
          onClick={() => signOut(auth)} 
          style={{ padding: '10px 20px', marginTop: '20px', cursor: 'pointer' }}
        >
          Выйти и сменить пользователя
        </button>
      </div>
    );
  }
  
  return children;
}

function AppRoutes() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
      <Route 
        path="/" 
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        } 
      />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  );
}