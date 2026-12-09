export type ApiSuccess<T> = { success: true; data: T };
export type ApiError = {
  success: false;
  error: { code: string; message: string };
};
export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export type Health = { status: "ok" };

export type AccountStatus = "invited" | "active" | "disabled";

export interface StaffProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  imageRef: string;
  jobTitle: string;
  department: string;
  status: AccountStatus;
  roles: string[];
  lastLogin: string | null;
  createdAt: string;
  updatedAt: string;
  invitationStatus: "pending" | "accepted" | "none";
}

export interface AuthUser extends StaffProfile {
  permissions: string[];
  sessionId: string;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RoleRecord {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  active: boolean;
  protected: boolean;
  system: boolean;
  assignedCount: number;
}

export type * from "./commerce.js";
