export type NotificationType =
  | "BOOKING_CREATED"
  | "WORKER_ASSIGNED"
  | "WORKER_ACCEPTED"
  | "WORKER_ON_THE_WAY"
  | "WORKER_ARRIVED"
  | "SERVICE_STARTED"
  | "BOOKING_COMPLETED"
  | "BOOKING_CANCELLED"
  | "BOOKING_REJECTED"
  | "BOOKING_REMATCHED"
  | "BOOKING_RESCHEDULED";

export interface NotificationPreferences {
  bookingUpdates: boolean;
  workerUpdates: boolean;
}

export interface NotificationPreferencesResponse {
  success: boolean;
  preferences: NotificationPreferences;
  message?: string;
}

export interface Notification {
  id: string;
  userId: string;
  bookingId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationsResponse {
  success: boolean;
  notifications: Notification[];
  unreadCount: number;
  message?: string;
}

export interface NotificationReadResponse {
  success: boolean;
  message: string;
  notification?: Notification;
  updatedCount?: number;
}
