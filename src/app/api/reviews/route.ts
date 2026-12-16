import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import {
  createReview,
  getWorkerReviews,
} from "@/services/review.service";

export async function POST(request: NextRequest) {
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
          message: "Only customers can create reviews.",
        },
        { status: 403 },
      );
    }

    const body = await request.json();

    const {
      bookingId,
      rating,
      comment,
    } = body;

    if (!bookingId || rating === undefined) {
      return NextResponse.json(
        {
          success: false,
          message: "Booking ID and rating are required.",
        },
        { status: 400 },
      );
    }

    const parsedRating =
      typeof rating === "number"
        ? rating
        : Number(rating);

    if (
      !Number.isInteger(parsedRating) ||
      parsedRating < 1 ||
      parsedRating > 5
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Rating must be an integer between 1 and 5.",
        },
        { status: 400 },
      );
    }

    const result = await createReview({
      bookingId,
      customerId: user.userId,
      rating: parsedRating,
      comment,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Review submitted successfully.",
        ...result,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create review error:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Internal Server Error";

    if (
      message === "Booking not found."
    ) {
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
        "You are not allowed to review this booking." ||
      message ===
        "This booking does not have an assigned worker."
    ) {
      return NextResponse.json(
        {
          success: false,
          message,
        },
        { status: 403 },
      );
    }

    if (
      message ===
        "You can only review a booking after the service is completed." ||
      message ===
        "This booking has already been reviewed."
    ) {
      return NextResponse.json(
        {
          success: false,
          message,
        },
        { status: 400 },
      );
    }

    if (
      message ===
      "Rating must be an integer between 1 and 5."
    ) {
      return NextResponse.json(
        {
          success: false,
          message,
        },
        { status: 400 },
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

export async function GET(request: NextRequest) {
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

    const { searchParams } = new URL(request.url);

    const workerId = searchParams.get("workerId");

    if (!workerId) {
      return NextResponse.json(
        {
          success: false,
          message: "workerId is required.",
        },
        { status: 400 },
      );
    }

    const reviews = await getWorkerReviews(workerId);

    return NextResponse.json(
      {
        success: true,
        reviews,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Get worker reviews error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}
