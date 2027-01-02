export type Role = 'owner' | 'purchaser' | 'engineer' | 'supervisor' | 'accounts' | 'staff' | 'project_manager' | 'hod' | 'director' | 'admin' | 'store_incharge' | 'service_head' | 'hr' | 'contractor' | 'worker';

export type User = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  organizationId: string;
  permissions: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  departmentId?: string | null;
  gpsTracking?: boolean; // true = GPS attendance; false/absent = standard attendance, no GPS
  employee?: { designation: string; joiningDate: string | null; address: string; reportingManagerId: string | null };
  emailNotifications?: boolean;
  notificationSound?: boolean;
  reminderRingSeconds?: number; // how long this person's reminders and alarms ring
  lastLoginAt?: string | null;
  createdAt?: string | null;
};
export type Organization = { id: string; name: string; phone: string | null; features?: { payroll: boolean } };

export type AuthResponse = { accessToken: string; refreshToken: string; user: User; organization: Organization };

export type SignInInput = { email: string; password: string };
