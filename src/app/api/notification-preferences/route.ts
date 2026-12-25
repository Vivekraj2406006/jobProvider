import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import {
  getUserNotificationPreferences,
  updateUserNotificationPreferences,
} from "@/services/notification.service";
import type { NotificationPreferences } from "@/types/notification";

function hasOwn(obj: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export async function GET(request: NextRequest) {
  try {
    let authUser: Awaited<ReturnType<typeof getCurrentUser>>;

    try {
      authUser = await getCurrentUser(request);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 },
      );
    }

    const preferences = await getUserNotificationPreferences(authUser.userId);

    if (!preferences) {
      return NextResponse.json(
        {
          success: false,
          message: "User not found",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        preferences,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Get notification preferences error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load notification preferences",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    let authUser: Awaited<ReturnType<typeof getCurrentUser>>;

    try {
      authUser = await getCurrentUser(request);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 },
      );
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await request.json();

      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid request body",
          },
          { status: 400 },
        );
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body",
        },
        { status: 400 },
      );
    }

    // Explicitly whitelist supported boolean preference fields only.
    const updates: Partial<NotificationPreferences> = {};

    if (hasOwn(body, "bookingUpdates")) {
      if (typeof body.bookingUpdates !== "boolean") {
        return NextResponse.json(
          {
            success: false,
            message: "bookingUpdates must be a boolean",
          },
          { status: 400 },
        );
      }

      updates.bookingUpdates = body.bookingUpdates;
    }

    if (hasOwn(body, "workerUpdates")) {
      if (typeof body.workerUpdates !== "boolean") {
        return NextResponse.json(
          {
            success: false,
            message: "workerUpdates must be a boolean",
          },
          { status: 400 },
        );
      }

      updates.workerUpdates = body.workerUpdates;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide at least one valid notification preference to update",
        },
        { status: 400 },
      );
    }

    const preferences = await updateUserNotificationPreferences(
      authUser.userId,
      updates,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Notification preferences updated successfully",
        preferences,
      },
      { status: 200 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "User not found",
        },
        { status: 404 },
      );
    }

    console.error("Update notification preferences error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update notification preferences",
      },
      { status: 500 },
    );
  }
}
