import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import { prisma } from "@/lib/prisma";

import { cancelBookingByCustomer } from "@/services/booking/cancellation";
import { rescheduleBookingByCustomer } from "@/services/booking/rescheduling";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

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
          message: "Only customers can view bookings",
        },
        { status: 403 },
      );
    }

    const { id } = await context.params;

    const booking = await prisma.booking.findFirst({
      where: {
        id,
        customerId: user.userId,
      },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            description: true,
            category: true,
            imageUrl: true,
          },
        },

        package: {
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            durationMin: true,
          },
        },

        address: {
          select: {
            id: true,
            label: true,
            name: true,
            phone: true,
            addressLine: true,
            area: true,
            city: true,
            state: true,
            pincode: true,
            latitude: true,
            longitude: true,
          },
        },

        worker: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },

        workerAttempts: {
          orderBy: {
            createdAt: "asc",
          },

          select: {
            id: true,
            workerId: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!booking) {
      return NextResponse.json(
        {
          success: false,
          message: "Booking not found",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        booking,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Get customer booking error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(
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
          message: "Only customers can update bookings",
        },
        { status: 403 },
      );
    }

    const { id } = await context.params;

    let body: {
      action?: string;
      date?: string;
      startTime?: string;
    } = {};

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * CANCEL BOOKING
     * ---------------------------------------------------------
     */
    if (body.action === "cancel") {
      const booking = await cancelBookingByCustomer(
        id,
        user.userId,
      );

      return NextResponse.json(
        {
          success: true,
          message: "Booking cancelled successfully",
          booking,
        },
        { status: 200 },
      );
    }

    /*
     * ---------------------------------------------------------
     * RESCHEDULE BOOKING
     * ---------------------------------------------------------
     */
    if (body.action === "reschedule") {
      if (!body.date || !body.startTime) {
        return NextResponse.json(
          {
            success: false,
            message:
              "New date and start time are required.",
          },
          { status: 400 },
        );
      }

      const result = await rescheduleBookingByCustomer(
        id,
        user.userId,
        {
          date: body.date,
          startTime: body.startTime,
        },
      );

      return NextResponse.json(
        {
          success: true,

          message: result.assigned
            ? "Booking rescheduled and a worker has been assigned."
            : "Booking rescheduled. We are looking for an available worker.",

          booking: result.booking,

          assigned: result.assigned,

          workerId: result.workerId,

          matchingReason: result.matchingReason,
        },
        { status: 200 },
      );
    }

    /*
     * ---------------------------------------------------------
     * INVALID ACTION
     * ---------------------------------------------------------
     */
    return NextResponse.json(
      {
        success: false,
        message: "Invalid booking action",
      },
      { status: 400 },
    );
  } catch (error) {
    /*
     * ---------------------------------------------------------
     * BOOKING NOT FOUND
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message === "BOOKING_NOT_FOUND"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Booking not found",
        },
        { status: 404 },
      );
    }

    /*
     * ---------------------------------------------------------
     * BOOKING STATE CHANGED
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message === "BOOKING_STATE_CHANGED"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "This booking was updated before it could be changed. Please refresh and try again.",
        },
        { status: 409 },
      );
    }

    /*
     * ---------------------------------------------------------
     * CANNOT CANCEL
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message.startsWith(
        "BOOKING_CANNOT_BE_CANCELLED:",
      )
    ) {
      const status = error.message.split(":")[1];

      return NextResponse.json(
        {
          success: false,
          message: `Booking cannot be cancelled while it is ${status
            .toLowerCase()
            .replaceAll("_", " ")}.`,
        },
        { status: 409 },
      );
    }

    /*
     * ---------------------------------------------------------
     * CANNOT RESCHEDULE
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message.startsWith(
        "BOOKING_CANNOT_BE_RESCHEDULED:",
      )
    ) {
      const status = error.message.split(":")[1];

      return NextResponse.json(
        {
          success: false,
          message: `Booking cannot be rescheduled while it is ${status
            .toLowerCase()
            .replaceAll("_", " ")}.`,
        },
        { status: 409 },
      );
    }

    /*
     * ---------------------------------------------------------
     * INVALID DATE
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message === "INVALID_DATE"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a valid date.",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * INVALID TIME
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message === "INVALID_TIME"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a valid start time.",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * NEW TIME MUST BE IN FUTURE
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message ===
        "BOOKING_TIME_MUST_BE_IN_FUTURE"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The new booking time must be in the future.",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * SAME DATE + TIME
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message === "SAME_BOOKING_TIME"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The new date and time are the same as the current booking.",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * INVALID EXISTING DURATION
     * ---------------------------------------------------------
     */
    if (
      error instanceof Error &&
      error.message ===
        "INVALID_EXISTING_BOOKING_DURATION"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The current booking has an invalid duration.",
        },
        { status: 500 },
      );
    }

    /*
     * ---------------------------------------------------------
     * GENERIC ERROR
     * ---------------------------------------------------------
     */
    console.error("Update customer booking error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update booking",
      },
      { status: 500 },
    );
  }
}
   