import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!user) {
      setSocket((prev) => { prev?.disconnect(); return null; });
      return;
    }
    const SOCKET_URL = import.meta.env.VITE_API_URL || '/';
    const s = io(SOCKET_URL, { withCredentials: true });
    s.on('connect', () => console.log('[socket] connected', s.id));
    s.on('connect_error', (e) => console.error('[socket] connect_error', e.message));
    s.on('disconnect', (r) => console.log('[socket] disconnect', r));
    setSocket(s);
    return () => { s.disconnect(); };
  }, [user]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}