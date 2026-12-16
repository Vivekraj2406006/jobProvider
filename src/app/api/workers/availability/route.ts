import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/getCurrentUser";

interface AvailabilityInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive?: boolean;
}

function isValidTime(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }

  const [hours, minutes] = value.split(":").map(Number);

  return (
    Number.isInteger(hours) &&
    Number.isInteger(minutes) &&
    hours >= 0 &&
    hours <= 23 &&
    minutes >= 0 &&
    minutes <= 59
  );
}

function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);

  return hours * 60 + minutes;
}

async function getWorkerForUser(userId: string) {
  return prisma.worker.findUnique({
    where: {
      userId,
    },
    select: {
      id: true,
      isAvailable: true,
    },
  });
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

    if (user.role !== "WORKER") {
      return NextResponse.json(
        {
          success: false,
          message: "Only workers can access availability",
        },
        { status: 403 },
      );
    }

    const worker = await getWorkerForUser(user.userId);

    if (!worker) {
      return NextResponse.json(
        {
          success: false,
          message: "Worker profile not found",
        },
        { status: 404 },
      );
    }

    const availability =
      await prisma.workerAvailability.findMany({
        where: {
          workerId: worker.id,
        },
        orderBy: {
          dayOfWeek: "asc",
        },
      });

    return NextResponse.json(
      {
        success: true,
        availability,
      },
      { status: 200 },
    );
  } catch (error) {

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}

/*
 * Replace the worker's complete weekly schedule.
 *
 * Frontend sends the entire weekly schedule.
 * Backend replaces the existing schedule atomically.
 */
export async function PUT(request: NextRequest) {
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

    if (user.role !== "WORKER") {
      return NextResponse.json(
        {
          success: false,
          message: "Only workers can update availability",
        },
        { status: 403 },
      );
    }

    const worker = await getWorkerForUser(user.userId);

    if (!worker) {
      return NextResponse.json(
        {
          success: false,
          message: "Worker profile not found",
        },
        { status: 404 },
      );
    }

    let body: {
      availability?: unknown;
    };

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

    if (!Array.isArray(body.availability)) {
      return NextResponse.json(
        {
          success: false,
          message: "Availability must be an array",
        },
        { status: 400 },
      );
    }

    /*
     * From this point onward TypeScript knows this is an array.
     * We convert each validated item into our typed structure.
     */
    const availabilityInput: AvailabilityInput[] = [];

    const days = new Set<number>();

    for (const item of body.availability) {
      if (
        typeof item !== "object" ||
        item === null ||
        Array.isArray(item)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid availability item",
          },
          { status: 400 },
        );
      }

      const availabilityItem = item as {
        dayOfWeek?: unknown;
        startTime?: unknown;
        endTime?: unknown;
        isActive?: unknown;
      };

      /*
       * Validate day of week.
       */
      if (
        typeof availabilityItem.dayOfWeek !== "number" ||
        !Number.isInteger(availabilityItem.dayOfWeek) ||
        availabilityItem.dayOfWeek < 0 ||
        availabilityItem.dayOfWeek > 6
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid day of week",
          },
          { status: 400 },
        );
      }

      /*
       * Database constraint:
       * @@unique([workerId, dayOfWeek])
       *
       * Therefore only one availability entry per day is allowed.
       */
      if (days.has(availabilityItem.dayOfWeek)) {
        return NextResponse.json(
          {
            success: false,
            message: `Duplicate availability for day ${availabilityItem.dayOfWeek}`,
          },
          { status: 400 },
        );
      }

      days.add(availabilityItem.dayOfWeek);

      /*
       * Validate start and end time.
       */
      if (
        !isValidTime(availabilityItem.startTime) ||
        !isValidTime(availabilityItem.endTime)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Time must use valid HH:mm format",
          },
          { status: 400 },
        );
      }

      const startMinutes = timeToMinutes(
        availabilityItem.startTime,
      );

      const endMinutes = timeToMinutes(
        availabilityItem.endTime,
      );

      if (startMinutes >= endMinutes) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid availability time range",
          },
          { status: 400 },
        );
      }

      /*
       * isActive is optional, but when provided it must be boolean.
       */
      if (
        availabilityItem.isActive !== undefined &&
        typeof availabilityItem.isActive !== "boolean"
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "isActive must be a boolean",
          },
          { status: 400 },
        );
      }

      /*
       * Store the already validated item in a typed array.
       */
      availabilityInput.push({
        dayOfWeek: availabilityItem.dayOfWeek,
        startTime: availabilityItem.startTime,
        endTime: availabilityItem.endTime,
        isActive: availabilityItem.isActive ?? true,
      });
    }

    /*
     * Replace the complete weekly schedule atomically.
     */
    await prisma.$transaction(async (tx) => {
      await tx.workerAvailability.deleteMany({
        where: {
          workerId: worker.id,
        },
      });

      if (availabilityInput.length > 0) {
        await tx.workerAvailability.createMany({
          data: availabilityInput.map((item) => ({
            workerId: worker.id,
            dayOfWeek: item.dayOfWeek,
            startTime: item.startTime,
            endTime: item.endTime,
            isActive: item.isActive ?? true,
          })),
        });
      }
    });

    const availability =
      await prisma.workerAvailability.findMany({
        where: {
          workerId: worker.id,
        },
        orderBy: {
          dayOfWeek: "asc",
        },
      });

    return NextResponse.json(
      {
        success: true,
        message: "Availability updated successfully",
        availability,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Update worker availability error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}

/*
 * Toggle worker online/offline status.
 *
 * PATCH body:
 * {
 *   "isAvailable": true
 * }
 */
export async function PATCH(request: NextRequest) {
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

    if (user.role !== "WORKER") {
      return NextResponse.json(
        {
          success: false,
          message: "Only workers can change availability status",
        },
        { status: 403 },
      );
    }

    const worker = await getWorkerForUser(user.userId);

    if (!worker) {
      return NextResponse.json(
        {
          success: false,
          message: "Worker profile not found",
        },
        { status: 404 },
      );
    }

    let body: {
      isAvailable?: unknown;
    };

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

    if (typeof body.isAvailable !== "boolean") {
      return NextResponse.json(
        {
          success: false,
          message: "isAvailable must be a boolean",
        },
        { status: 400 },
      );
    }

    const updatedWorker = await prisma.worker.update({
      where: {
        id: worker.id,
      },
      data: {
        isAvailable: body.isAvailable,
      },
      select: {
        id: true,
        isAvailable: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: updatedWorker.isAvailable
          ? "Worker is now online"
          : "Worker is now offline",
        isAvailable: updatedWorker.isAvailable,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error(
      "Toggle worker availability error:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}
