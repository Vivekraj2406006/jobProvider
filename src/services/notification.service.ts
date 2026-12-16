import { NotificationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";

interface CreateNotificationInput {
  userId: string;
  bookingId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
}

export async function createNotification(
  input: CreateNotificationInput,
) {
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

  return prisma.$transaction(
    notifications.map((notification) =>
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
