import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import { getWorkerProfile } from "@/services/worker/profile";

export async function GET(request: NextRequest) {
  try {
    /*
     * ---------------------------------------------------------
     * AUTHENTICATION
     * ---------------------------------------------------------
     */
    const user = await getCurrentUser(request);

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
     * ---------------------------------------------------------
     * ROLE CHECK
     * ---------------------------------------------------------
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

    /*
     * ---------------------------------------------------------
     * GET OWN WORKER PROFILE
     * ---------------------------------------------------------
     */
    const profile = await getWorkerProfile(user.userId);

    return NextResponse.json(
      {
        success: true,
        profile,
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    console.error("Worker profile error:", error);

    /*
     * Worker profile does not exist.
     */
    if (
      error instanceof Error &&
      error.message === "Worker profile not found."
    ) {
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

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load worker profile.",
      },
      {
        status: 500,
      },
    );
  }
}
