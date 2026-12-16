import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";

import { getWorkerBookingDetails } from "@/services/worker/bookingDetails";

import {
  BookingAction,
  updateBookingStatus,
} from "@/services/worker/bookingWorkflow";

interface Params {
  params: Promise<{
    id: string;
  }>;
}

function isExpectedBookingConflict(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message;

  return (
    message ===
      "This booking is not assigned to you." ||
    message ===
      "Booking was already updated. Please refresh and try again." ||
    message ===
      "Worker assignment history could not be updated." ||
    message ===
      "Worker assignment history could not be updated for rejection." ||
    message ===
      "Booking was already updated. Please refresh and try again."
  );
}

export async function GET(
  request: NextRequest,
  { params }: Params,
) {
  try {
    const user = await getCurrentUser(request);

    /*
     * No valid login/token.
     */
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        {
          status: 401,
        },
      );
    }

    /*
     * Only workers can access this route.
     */
    if (user.role !== "WORKER") {
      return NextResponse.json(
        {
          success: false,
          message: "Access denied. Worker account required.",
        },
        {
          status: 403,
        },
      );
    }

    const { id } = await params;

    const booking = await getWorkerBookingDetails(
      user.userId,
      id,
    );

    return NextResponse.json(
      {
        success: true,
        booking,
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    console.error("Worker booking details error:", error);

    /*
     * Authentication/ownership/service errors.
     */
    if (error instanceof Error) {
      if (error.message === "Worker profile not found.") {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 404,
          },
        );
      }

      if (error.message === "Booking not found.") {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 404,
          },
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load booking.",
      },
      {
        status: 500,
      },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: Params,
) {
  try {
    const user = await getCurrentUser(request);

    /*
     * No valid login/token.
     */
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        {
          status: 401,
        },
      );
    }

    /*
     * Only workers can change booking status.
     */
    if (user.role !== "WORKER") {
      return NextResponse.json(
        {
          success: false,
          message: "Access denied. Worker account required.",
        },
        {
          status: 403,
        },
      );
    }

    const { id } = await params;

    let body: {
      action?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body.",
        },
        {
          status: 400,
        },
      );
    }

    const action = body.action;

    if (!action) {
      return NextResponse.json(
        {
          success: false,
          message: "Action is required.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * The service performs the final runtime validation
     * of the action.
     */
    const booking = await updateBookingStatus(
      user.userId,
      id,
      action as BookingAction,
    );

    return NextResponse.json(
      {
        success: true,
        message: "Booking updated successfully.",
        booking,
      },
      {
        status: 200,
      },
    );
  } catch (error) {

    if (error instanceof Error) {
      /*
       * Worker profile does not exist.
       */
      if (error.message === "Worker not found.") {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 404,
          },
        );
      }

      /*
       * Booking does not exist.
       */
      if (error.message === "Booking not found.") {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 404,
          },
        );
      }

      /*
       * The booking exists but belongs to another worker.
       */
      if (
        error.message ===
        "This booking is not assigned to you."
      ) {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 403,
          },
        );
      }

      /*
       * Invalid transition or concurrent update.
       */
      if (
        error.message.startsWith("Cannot perform") ||
        isExpectedBookingConflict(error)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 409,
          },
        );
      }

      /*
       * Invalid action.
       */
      if (error.message === "Invalid booking action.") {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 400,
          },
        );
      }

      /*
       * Assignment history problems are conflicts because the
       * database state is inconsistent with the requested action.
       */
      if (
        error.message ===
          "Worker assignment history could not be updated." ||
        error.message ===
          "Worker assignment history could not be updated for rejection."
      ) {
        return NextResponse.json(
          {
            success: false,
            message: error.message,
          },
          {
            status: 409,
          },
        );
      }

      /*
       * Unexpected errors.
       */
      return NextResponse.json(
        {
          success: false,
          message: "Failed to update booking.",
        },
        {
          status: 500,
        },
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update booking.",
      },
      {
        status: 500,
      },
    );
  }
}
