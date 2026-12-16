import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import { getBookingReview } from "@/services/review.service";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function GET(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const user = await getCurrentUser(request);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 },
      );
    }

    if (user.role !== "CUSTOMER") {
      return NextResponse.json(
        {
          success: false,
          message: "Only customers can view this review.",
        },
        { status: 403 },
      );
    }

    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message: "Booking ID is required.",
        },
        { status: 400 },
      );
    }

    const review = await getBookingReview(
      id,
      user.userId,
    );

    return NextResponse.json(
      {
        success: true,
        review,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Get booking review error:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Internal Server Error";

    if (message === "Booking not found.") {
      return NextResponse.json(
        {
          success: false,
          message,
        },
        { status: 404 },
      );
    }

    if (
      message ===
      "You are not allowed to view this booking review."
    ) {
      return NextResponse.json(
        {
          success: false,
          message,
        },
        { status: 403 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}
