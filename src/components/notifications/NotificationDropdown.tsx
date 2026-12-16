"use client";

import Link from "next/link";
import {
  Bell,
  BellRing,
  CheckCheck,
  CircleCheck,
  Clock3,
  MapPin,
  Truck,
  UserCheck,
  XCircle,
  Wrench,
} from "lucide-react";

import type { Notification } from "@/types/notification";

interface NotificationDropdownProps {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  onMarkAsRead: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
  onClose: () => void;
}

function getNotificationIcon(type: Notification["type"]) {
  switch (type) {
    case "BOOKING_CREATED":
      return <Bell size={16} />;

    case "WORKER_ASSIGNED":
      return <UserCheck size={16} />;

    case "WORKER_ACCEPTED":
      return <CircleCheck size={16} />;

    case "WORKER_ON_THE_WAY":
      return <Truck size={16} />;

    case "WORKER_ARRIVED":
      return <MapPin size={16} />;

    case "SERVICE_STARTED":
      return <Wrench size={16} />;

    case "BOOKING_COMPLETED":
      return <CircleCheck size={16} />;

    case "BOOKING_CANCELLED":
      return <XCircle size={16} />;

    case "BOOKING_REJECTED":
      return <XCircle size={16} />;

    case "BOOKING_REMATCHED":
      return <UserCheck size={16} />;

    default:
      return <Bell size={16} />;
  }
}

function getNotificationIconClass(
  type: Notification["type"],
) {
  switch (type) {
    case "BOOKING_COMPLETED":
      return "bg-emerald-50 text-emerald-600";

    case "BOOKING_CANCELLED":
    case "BOOKING_REJECTED":
      return "bg-red-50 text-red-600";

    case "WORKER_ON_THE_WAY":
      return "bg-blue-50 text-blue-600";

    case "WORKER_ARRIVED":
      return "bg-violet-50 text-violet-600";

    case "SERVICE_STARTED":
      return "bg-amber-50 text-amber-600";

    default:
      return "bg-[#C8A56A]/10 text-[#A07840]";
  }
}

function formatTime(dateString: string) {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = Date.now();
  const diff = Math.max(0, now - date.getTime());

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 30) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  if (hours < 24) {
    return `${hours}h ago`;
  }

  if (days < 7) {
    return `${days}d ago`;
  }

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== new Date().getFullYear()
      ? "numeric"
      : undefined,
  });
}

export default function NotificationDropdown({
  notifications,
  unreadCount,
  loading,
  onMarkAsRead,
  onMarkAllAsRead,
  onClose,
}: NotificationDropdownProps) {
  return (
    <div className="absolute right-0 top-12 z-[70] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#E7DED2]/90 bg-[#FFFEFB] shadow-[0_10px_40px_rgba(100,80,40,0.15)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E7DED2]/70 px-4 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <BellRing
              size={17}
              className="text-[#A07840]"
            />

            <h3 className="text-sm font-bold text-[#3D2B1F]">
              Notifications
            </h3>

            {unreadCount > 0 && (
              <span className="rounded-full bg-[#A07840] px-2 py-0.5 text-[10px] font-bold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </div>

          <p className="mt-0.5 text-[11px] text-[#9B8D7E]">
            Stay updated on your bookings
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllAsRead}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#A07840] transition hover:bg-[#F7F2EB]"
          >
            <CheckCheck size={14} />
            Mark all
          </button>
        )}
      </div>

      {/* Content */}
      <div className="max-h-[28rem] overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex gap-3 animate-pulse"
              >
                <div className="h-9 w-9 shrink-0 rounded-xl bg-[#F1EAE1]" />

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3 w-32 rounded bg-[#F1EAE1]" />
                  <div className="h-2.5 w-full rounded bg-[#F1EAE1]" />
                  <div className="h-2.5 w-20 rounded bg-[#F1EAE1]" />
                </div>
              </div>
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7F2EB] text-[#C8A56A]">
              <Bell size={22} />
            </div>

            <h4 className="mt-4 text-sm font-bold text-[#3D2B1F]">
              You're all caught up
            </h4>

            <p className="mt-1.5 text-xs leading-5 text-[#9B8D7E]">
              New booking and service updates will appear
              here.
            </p>
          </div>
        ) : (
          <div>
            {notifications.map((notification) => {
              const icon = getNotificationIcon(
                notification.type,
              );

              const iconClass = getNotificationIconClass(
                notification.type,
              );

              const content = (
                <div
                  className={`group flex gap-3 border-b border-[#E7DED2]/50 px-4 py-3.5 transition ${
                    notification.isRead
                      ? "bg-[#FFFEFB] hover:bg-[#FCF8F2]"
                      : "bg-[#FFF8EF] hover:bg-[#FFF2E3]"
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
                  >
                    {icon}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <p
                        className={`min-w-0 flex-1 text-xs ${
                          notification.isRead
                            ? "font-semibold text-[#4A3F35]"
                            : "font-bold text-[#2F241C]"
                        }`}
                      >
                        {notification.title}
                      </p>

                      {!notification.isRead && (
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C87528]" />
                      )}
                    </div>

                    <p className="mt-1 text-[11px] leading-5 text-[#776B5F]">
                      {notification.message}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[10px] font-medium text-[#AAA096]">
                        <Clock3 size={11} />
                        {formatTime(notification.createdAt)}
                      </span>

                      {!notification.isRead && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            onMarkAsRead(notification.id);
                          }}
                          className="text-[10px] font-bold text-[#A07840] opacity-0 transition group-hover:opacity-100 hover:text-[#7D5D31]"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );

              if (notification.bookingId) {
                return (
                  <Link
                    key={notification.id}
                    href={`/dashboard/customer/bookings/${notification.bookingId}`}
                    onClick={() => {
                      if (!notification.isRead) {
                        onMarkAsRead(notification.id);
                      }

                      onClose();
                    }}
                  >
                    {content}
                  </Link>
                );
              }

              return (
                <div key={notification.id}>
                  {content}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="border-t border-[#E7DED2]/70 px-4 py-2.5">
          <p className="text-center text-[10px] text-[#AAA096]">
            Showing your latest {notifications.length}{" "}
            notifications
          </p>
        </div>
      )}
    </div>
  );
}
