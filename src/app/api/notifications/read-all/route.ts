import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { markAllNotificationsAsRead } from "@/services/notification.service";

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

export async function PATCH(request: NextRequest) {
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

    const result = await markAllNotificationsAsRead(user.userId);

    return NextResponse.json(
      {
        success: true,
        message: "All notifications marked as read.",
        updatedCount: result.count,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Mark All Notifications Read Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to mark notifications as read.",
      },
      { status: 500 }
    );
  }
}
 