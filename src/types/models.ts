import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'user' | 'admin';

export type AspectMode =
  | '300x300'
  | '1:1'
  | '16:9'
  | '9:16'
  | '4:5'
  | '3:4'
  | '4:3'
  | 'custom';

export interface AspectConfig {
  mode: AspectMode;
  width: number;
  height: number;
  label: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  avatarId: string;
  role: UserRole;
  downloadCount: number;
  createdAt: Timestamp | null;
  lastLoginAt: Timestamp | null;
}

export interface Category {
  id: string;
  name: string;
  iconUrl: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PlpFile {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  previewImageUrl: string;
  downloadUrl: string;
  aspect: AspectConfig;
  downloadCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserDownload {
  fileId: string;
  title: string;
  previewImageUrl: string;
  aspect: AspectConfig;
  downloadedAt: Timestamp | null;
  times: number;
}

export type WarningTarget = 'all' | 'user';

export interface WarningNotice {
  id: string;
  title: string;
  message: string;
  target: WarningTarget;
  targetUid: string | null;
  lockSeconds: number;
  active: boolean;
  createdAt: Timestamp | null;
  createdBy: string;
}

export interface WarningAck {
  warningId: string;
  acknowledgedAt: Timestamp | null;
}
