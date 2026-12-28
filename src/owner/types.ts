export type OwnerPageKey = 'overview' | 'users' | 'content' | 'messages' | 'settings';

export interface OwnerProfile {
  id: string;
  email: string;
  fullName: string;
  role: 'owner';
}

export interface OwnerUserItem {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt?: string;
}

export interface OwnerContentItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  body: string;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerMessageItem {
  id: string;
  messageType: 'feedback' | 'contact';
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface OwnerSiteSettings {
  siteName: string;
  tagline: string;
  supportEmail: string;
  publicSiteUrl: string;
  footerText: string;
  contactFormEnabled: boolean;
  maintenanceMode: boolean;
  updatedAt?: string;
}

export interface OwnerOverviewData {
  totalUsers: number;
  publishedContentCount: number | null;
  unreadMessagesCount: number | null;
  recentRegistrations: OwnerUserItem[];
  recentFeedback: OwnerMessageItem[];
  notice?: string;
}
