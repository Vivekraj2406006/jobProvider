import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import {
  getUserNotifications,
  getUnreadNotificationCount,
} from "@/services/notification.service";

function getBearerToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization");

  if (!authorization) {
    return null;
  }

  if (!authorization.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  return token || null;
}

export async function GET(request: NextRequest) {
  try {
    const token = getBearerToken(request);

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          message: "Authentication required.",
        },
        { status: 401 }
      );
    }

    const user = await verifyToken(token);

    if (!user?.userId) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid authentication token.",
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);

    const unreadOnlyParam = searchParams.get("unreadOnly");
    const limitParam = searchParams.get("limit");

    const unreadOnly = unreadOnlyParam === "true";

    let limit: number | undefined;

    if (limitParam !== null) {
      const parsedLimit = Number.parseInt(limitParam, 10);

      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        return NextResponse.json(
          {
            success: false,
            message: "limit must be a positive integer.",
          },
          { status: 400 }
        );
      }

      limit = Math.min(parsedLimit, 100);
    }

    const [notifications, unreadCount] = await Promise.all([
      getUserNotifications(user.userId, {
        unreadOnly,
        limit,
      }),
      getUnreadNotificationCount(user.userId),
    ]);

    return NextResponse.json(
      {
        success: true,
        notifications,
        unreadCount,
      },
      { status: 200 }
    );
  } catch (error) {

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load notifications.",
      },
      { status: 500 }
    );
  }
}
