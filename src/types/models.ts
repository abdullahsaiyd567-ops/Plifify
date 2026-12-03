import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'user' | 'admin';

export type PostType = 'official' | 'designer';
export type AuthorRole = 'admin' | 'designer';
export type DesignerStatus = 'pending' | 'approved' | 'rejected';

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
  postType: PostType;
  authorId: string;
  authorName: string;
  authorAvatarId: string;
  authorVerified: boolean;
  authorRole: AuthorRole;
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

export interface UserFavorite {
  fileId: string;
  title: string;
  previewImageUrl: string;
  aspect: AspectConfig;
  savedAt: Timestamp | null;
}

export interface DesignerApplication {
  uid: string;
  name: string;
  email: string;
  mobileNumber: string;
  socialUrl: string;
  bio: string;
  avatarId: string;
  status: DesignerStatus;
  reviewNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DesignerProfile {
  uid: string;
  name: string;
  avatarId: string;
  socialUrl: string;
  bio: string;
  status: DesignerStatus;
  blueVerified: boolean;
  isAdminBadge: boolean;
  followerCount: number;
  postCount: number;
  profileViewCount: number;
  totalDownloads: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DesignerFollower {
  followerUid: string;
  followerName: string;
  followerAvatarId: string;
  followedAt: Timestamp | null;
}

export interface DesignerProfileView {
  viewerUid: string;
  viewerName: string;
  viewerAvatarId: string;
  viewedAt: Timestamp | null;
  viewCount: number;
}

export interface DesignerFileDownload {
  id: string;
  fileId: string;
  fileTitle: string;
  previewImageUrl: string;
  downloaderUid: string;
  downloaderName: string;
  downloaderAvatarId: string;
  times: number;
  downloadedAt: Timestamp | null;
}

export interface DesignerPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarId: string;
  title: string;
  description: string;
  categoryId: string;
  previewImageUrl: string;
  downloadUrl: string;
  aspect: AspectConfig;
  status: DesignerStatus;
  reviewNote: string;
  publishedFileId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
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
