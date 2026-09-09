import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, getAuthenticatedUser, logout as logoutStorage, getUsers, initializeDemoData } from '@/lib/storage';
import { hashPassword, signToken, verifyToken } from '@/lib/authUtils';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Initialize demo data on first load
    initializeDemoData();
    
    // Check for existing session via token verification
    const verifyAndLoadSession = () => {
      try {
        const token = localStorage.getItem('cpr_jwt_token');
        if (token) {
          // This will throw if invalid or expired
          const payload = verifyToken(token);
          const authenticatedUser = getAuthenticatedUser();
          if (authenticatedUser) {
            setUser(authenticatedUser);
          } else {
            // User might have been deleted or deactivated
            logoutStorage();
          }
        }
      } catch (err) {
        console.error('Session verification failed:', err);
        logoutStorage();
      } finally {
        setIsLoading(false);
      }
    };

    verifyAndLoadSession();
  }, []);

  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const users = getUsers();
      const matchedUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
      
      if (!matchedUser) {
        return { success: false, error: 'User account not found.' };
      }
      
      const hashed = await hashPassword(password);
      if (matchedUser.password !== hashed) {
        return { success: false, error: 'Incorrect email or password.' };
      }
      
      if (matchedUser.status === 'Inactive') {
        return { success: false, error: 'This account has been deactivated. Please contact your administrator.' };
      }
      
      // Sign JWT token
      const token = signToken({
        userId: matchedUser.id,
        email: matchedUser.email,
        role: matchedUser.role,
        clientId: matchedUser.clientId,
      });
      
      localStorage.setItem('cpr_jwt_token', token);
      setUser(matchedUser);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'An error occurred during login.' };
    }
  };

  const logout = () => {
    logoutStorage();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

