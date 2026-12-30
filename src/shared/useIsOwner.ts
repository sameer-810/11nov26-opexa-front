import { useAuth } from './store/useAuthStore';

// The owner approves directly: no "Send For Approval", approver pickers or "asked above" notes. Only the role 'owner'.
export const useIsOwner = () => {
  try {
    return useAuth().user?.role === 'owner';
  } catch {
    return false; // drawn outside AuthProvider (component tests): nobody is signed in
  }
};
