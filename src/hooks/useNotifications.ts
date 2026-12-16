"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type {
  Notification,
  NotificationsResponse,
} from "@/types/notification";

interface UseNotificationsOptions {
  enabled?: boolean;
  pollInterval?: number;
}

export function useNotifications({
  enabled = true,
  pollInterval = 15000,
}: UseNotificationsOptions = {}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const mountedRef = useRef(true);

  const loadNotifications = useCallback(async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      if (mountedRef.current) {
        setNotifications([]);
        setUnreadCount(0);
        setLoading(false);
      }

      return;
    }

    try {
      setError("");

      const response = await fetch("/api/notifications?limit=50", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const data = (await response.json()) as NotificationsResponse;

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Failed to load notifications.",
        );
      }

      if (!mountedRef.current) {
        return;
      }

      setNotifications(
        Array.isArray(data.notifications) ? data.notifications : [],
      );

      setUnreadCount(
        typeof data.unreadCount === "number" ? data.unreadCount : 0,
      );
    } catch (err) {
      console.error("Failed to load notifications:", err);

      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load notifications.",
        );
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const markAsRead = useCallback(async (notificationId: string) => {
    const token = localStorage.getItem("token");

    if (!token) {
      return false;
    }

    try {
      const response = await fetch(
        `/api/notifications/${notificationId}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Failed to mark notification as read.",
        );
      }

      if (mountedRef.current) {
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === notificationId
              ? {
                  ...notification,
                  isRead: true,
                  readAt:
                    data.notification?.readAt ??
                    new Date().toISOString(),
                }
              : notification,
          ),
        );

        setUnreadCount((current) => Math.max(0, current - 1));
      }

      return true;
    } catch (err) {
      console.error(
        "Failed to mark notification as read:",
        err,
      );

      return false;
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      return false;
    }

    try {
      const response = await fetch(
        "/api/notifications/read-all",
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            "Failed to mark all notifications as read.",
        );
      }

      if (mountedRef.current) {
        const now = new Date().toISOString();

        setNotifications((current) =>
          current.map((notification) => ({
            ...notification,
            isRead: true,
            readAt: notification.readAt ?? now,
          })),
        );

        setUnreadCount(0);
      }

      return true;
    } catch (err) {
      console.error(
        "Failed to mark all notifications as read:",
        err,
      );

      return false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    void loadNotifications();

    const interval = window.setInterval(() => {
      void loadNotifications();
    }, pollInterval);

    return () => {
      window.clearInterval(interval);
    };
  }, [enabled, loadNotifications, pollInterval]);

  useEffect(() => {
    const handleAuthChange = () => {
      void loadNotifications();
    };

    window.addEventListener("auth-change", handleAuthChange);

    return () => {
      window.removeEventListener(
        "auth-change",
        handleAuthChange,
      );
    };
  }, [loadNotifications]);

  return {
    notifications,
    unreadCount,
    loading,
    error,
    refresh: loadNotifications,
    markAsRead,
    markAllAsRead,
  };
}
