import { NotificationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { NotificationPreferences } from "@/types/notification";

export type NotificationPreferenceKey = keyof NotificationPreferences;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  bookingUpdates: true,
  workerUpdates: true,
};

const NOTIFICATION_TYPE_PREFERENCE_MAP: Record<
  NotificationType,
  NotificationPreferenceKey
> = {
  BOOKING_CREATED: "bookingUpdates",
  BOOKING_CANCELLED: "bookingUpdates",
  BOOKING_RESCHEDULED: "bookingUpdates",
  BOOKING_COMPLETED: "bookingUpdates",
  BOOKING_REJECTED: "bookingUpdates",
  BOOKING_REMATCHED: "bookingUpdates",
  WORKER_ASSIGNED: "workerUpdates",
  WORKER_ACCEPTED: "workerUpdates",
  WORKER_ON_THE_WAY: "workerUpdates",
  WORKER_ARRIVED: "workerUpdates",
  SERVICE_STARTED: "workerUpdates",
};

interface CreateNotificationInput {
  userId: string;
  bookingId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
}

function formatPreferences(user: {
  notifyBookingUpdates: boolean;
  notifyWorkerUpdates: boolean;
}): NotificationPreferences {
  return {
    bookingUpdates: user.notifyBookingUpdates,
    workerUpdates: user.notifyWorkerUpdates,
  };
}

export function getNotificationPreferenceKey(
  type: NotificationType,
): NotificationPreferenceKey {
  return NOTIFICATION_TYPE_PREFERENCE_MAP[type];
}

function isNotificationEnabled(
  preferences: NotificationPreferences,
  type: NotificationType,
) {
  const key = getNotificationPreferenceKey(type);
  return preferences[key];
}

export async function getUserNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences | null> {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      notifyBookingUpdates: true,
      notifyWorkerUpdates: true,
    },
  });

  if (!user) {
    return null;
  }

  return formatPreferences(user);
}

export async function updateUserNotificationPreferences(
  userId: string,
  updates: Partial<NotificationPreferences>,
): Promise<NotificationPreferences> {
  const data: {
    notifyBookingUpdates?: boolean;
    notifyWorkerUpdates?: boolean;
  } = {};

  if (typeof updates.bookingUpdates === "boolean") {
    data.notifyBookingUpdates = updates.bookingUpdates;
  }

  if (typeof updates.workerUpdates === "boolean") {
    data.notifyWorkerUpdates = updates.workerUpdates;
  }

  const updatedUser = await prisma.user.update({
    where: {
      id: userId,
    },
    data,
    select: {
      notifyBookingUpdates: true,
      notifyWorkerUpdates: true,
    },
  });

  return formatPreferences(updatedUser);
}

export async function createNotification(
  input: CreateNotificationInput,
) {
  const preferences = await getUserNotificationPreferences(input.userId);

  if (!preferences || !isNotificationEnabled(preferences, input.type)) {
    return null;
  }

  return prisma.notification.create({
    data: {
      userId: input.userId,
      bookingId: input.bookingId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
    },
  });
}

export async function createNotifications(
  notifications: CreateNotificationInput[],
) {
  if (notifications.length === 0) {
    return [];
  }

  const userIds = Array.from(
    new Set(notifications.map((notification) => notification.userId)),
  );

  // Batch fetch recipient preferences in one query to avoid N+1 reads.
  const users = await prisma.user.findMany({
    where: {
      id: {
        in: userIds,
      },
    },
    select: {
      id: true,
      notifyBookingUpdates: true,
      notifyWorkerUpdates: true,
    },
  });

  const preferencesByUserId = new Map<string, NotificationPreferences>();

  for (const user of users) {
    preferencesByUserId.set(user.id, formatPreferences(user));
  }

  const allowedNotifications = notifications.filter((notification) => {
    const preferences = preferencesByUserId.get(notification.userId);

    if (!preferences) {
      return false;
    }

    return isNotificationEnabled(preferences, notification.type);
  });

  if (allowedNotifications.length === 0) {
    return [];
  }

  return prisma.$transaction(
    allowedNotifications.map((notification) =>
      prisma.notification.create({
        data: {
          userId: notification.userId,
          bookingId: notification.bookingId ?? null,
          type: notification.type,
          title: notification.title,
          message: notification.message,
        },
      }),
    ),
  );
}

export async function getUserNotifications(
  userId: string,
  options?: {
    unreadOnly?: boolean;
    limit?: number;
  },
) {
  const limit = Math.min(
    Math.max(options?.limit ?? 50, 1),
    100,
  );

  return prisma.notification.findMany({
    where: {
      userId,
      ...(options?.unreadOnly
        ? { isRead: false }
        : {}),
    },
    orderBy: {
      createdAt: "desc",
    },
    take: limit,
  });
}

export async function getUnreadNotificationCount(
  userId: string,
) {
  return prisma.notification.count({
    where: {
      userId,
      isRead: false,
    },
  });
}

export async function markNotificationAsRead(
  notificationId: string,
  userId: string,
) {
  return prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
}

export async function markAllNotificationsAsRead(
  userId: string,
) {
  return prisma.notification.updateMany({
    where: {
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
}
