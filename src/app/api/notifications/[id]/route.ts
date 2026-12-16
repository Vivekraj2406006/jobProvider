import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { markNotificationAsRead } from "@/services/notification.service";

interface RouteContext {
  params: Promise<{
    id: string;
  }>; 
}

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

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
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

    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message: "Notification ID is required.",
        },
        { status: 400 }
      );
    }

    const updatedNotification = await markNotificationAsRead(
      id,
      user.userId
    );

    if (!updatedNotification) {
      return NextResponse.json(
        {
          success: false,
          message: "Notification not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Notification marked as read.",
        notification: updatedNotification,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Notification PATCH Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update notification.",
      },
      { status: 500 }
    );
  }
}
