import { BookingStatus, NotificationType } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { assignWorkerToBooking } from "@/services/booking/matching";
import { createNotification } from "@/services/notification.service";

const RESCHEDULABLE_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.ASSIGNED,
  BookingStatus.ACCEPTED,
];

const BOOKING_TIME_ZONE = "Asia/Kolkata";

interface RescheduleInput {
  date: string;
  startTime: string;
}

/**
 * Notification failures must never make a successful reschedule fail.
 */
async function safelyCreateNotification(input: {
  userId: string;
  bookingId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
}) {
  try {
    await createNotification(input);
  } catch (error) {
    console.error("Failed to create reschedule notification:", error);
  }
}

/**
 * Check whether a string is a valid YYYY-MM-DD date.
 */
function isValidDateString(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Check whether a string is a valid HH:mm time.
 */
function isValidTimeString(value: string) {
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

/**
 * Build an exact India-local DateTime.
 *
 * The application uses Asia/Kolkata for booking date/time calculations.
 */
function buildIndiaDateTime(date: string, time: string) {
  if (!isValidDateString(date)) {
    throw new Error("INVALID_DATE");
  }

  if (!isValidTimeString(time)) {
    throw new Error("INVALID_TIME");
  }

  const [hours, minutes] = time.split(":").map(Number);

  const result = new Date(
    `${date}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0",
    )}:00+05:30`,
  );

  if (Number.isNaN(result.getTime())) {
    throw new Error("INVALID_DATE");
  }

  return result;
}

/**
 * Create the scheduledDate value using midnight in India.
 */
function buildIndiaDate(date: string) {
  return buildIndiaDateTime(date, "00:00");
}

/**
 * Format a Date into YYYY-MM-DD in the application's timezone.
 */
function formatDateInIndia(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BOOKING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(date);
}

/**
 * Format a Date into HH:mm in the application's timezone.
 */
function formatTimeInIndia(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: BOOKING_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);

  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";

  return `${hour}:${minute}`;
}

export async function rescheduleBookingByCustomer(
  bookingId: string,
  customerId: string,
  input: RescheduleInput,
) {
  /*
   * Load the booking and preserve the duration that was actually
   * stored on this booking.
   *
   * We intentionally do NOT recalculate the duration from the
   * current package record because package duration could have
   * changed after this booking was originally created.
   */
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      customerId,
    },

    include: {
      service: {
        select: {
          id: true,
          name: true,
        },
      },

      worker: {
        select: {
          id: true,
          userId: true,
        },
      },
    },
  });

  if (!booking) {
    throw new Error("BOOKING_NOT_FOUND");
  }

  /*
   * Only bookings that have not started are reschedulable.
   */
  if (!RESCHEDULABLE_STATUSES.includes(booking.status)) {
    throw new Error(`BOOKING_CANNOT_BE_RESCHEDULED:${booking.status}`);
  }

  const newStartTime = buildIndiaDateTime(input.date, input.startTime);

  /* 
   * The booking must be scheduled in the future.
   */
  if (newStartTime.getTime() <= Date.now()) {
    throw new Error("BOOKING_TIME_MUST_BE_IN_FUTURE");
  }

  /*
   * Preserve the exact duration of the existing booking.
   */
  const originalDurationMs =
    booking.endTime.getTime() - booking.startTime.getTime();

  if (originalDurationMs <= 0) {
    throw new Error("INVALID_EXISTING_BOOKING_DURATION");
  }

  const newEndTime = new Date(newStartTime.getTime() + originalDurationMs);

  const newScheduledDate = buildIndiaDate(input.date);

  /*
   * Prevent a reschedule to exactly the same slot.
   */
  const existingDate = formatDateInIndia(booking.startTime);
  const existingStartTime = formatTimeInIndia(booking.startTime);
  const existingEndTime = booking.endTime.getTime();

  if (
    existingDate === input.date &&
    existingStartTime === input.startTime &&
    existingEndTime === newEndTime.getTime()
  ) {
    throw new Error("SAME_BOOKING_TIME");
  }

  const previousStatus = booking.status;
  const previousWorker = booking.worker;

  /*
   * Atomically update only if the booking is still in the state
   * we originally loaded.
   *
   * This prevents a stale reschedule request from overwriting a
   * booking that another request has already changed.
   */
  const updateResult = await prisma.$transaction(async (tx) => {
    const result = await tx.booking.updateMany({
      where: {
        id: booking.id,
        customerId,
        status: previousStatus,
        workerId: previousWorker?.id ?? null,
      },

      data: {
        scheduledDate: newScheduledDate,
        startTime: newStartTime,
        endTime: newEndTime,

        /*
         * Release the previous worker.
         *
         * The existing matching service will select a suitable
         * worker for the new date/time.
         */
        workerId: null,

        status: BookingStatus.PENDING,
      },
    });

    return result;
  });

  if (updateResult.count === 0) {
    throw new Error("BOOKING_STATE_CHANGED");
  }

  /*
   * Inform the customer that the booking was rescheduled.
   */
  await safelyCreateNotification({
    userId: customerId,
    bookingId: booking.id,
    type: NotificationType.BOOKING_RESCHEDULED,
    title: "Booking rescheduled",
    message: `Your ${booking.service.name} booking has been rescheduled to ${input.date} at ${input.startTime}.`,
  });

  /*
   * Inform the previous worker that the booking slot changed
   * and they are no longer assigned to it.
   */
  if (previousWorker) {
    await safelyCreateNotification({
      userId: previousWorker.userId,
      bookingId: booking.id,
      type: NotificationType.BOOKING_RESCHEDULED,
      title: "Booking rescheduled",
      message: `A ${booking.service.name} booking previously assigned to you has been rescheduled and is being rematched.`,
    });
  }

  /*
   * Re-run the existing matching system.
   *
   * IMPORTANT:
   * We intentionally do not duplicate any worker-matching logic
   * here. assignWorkerToBooking() will use the newly updated:
   *
   * - scheduledDate
   * - startTime
   * - endTime
   * - address
   * - worker availability
   * - worker conflicts
   * - distance
   * - skill matching
   * - previous rejection history
   */
  const matchingResult = await assignWorkerToBooking(booking.id);

  /*
   * Fetch the final booking state after matching.
   */
  const finalBooking = await prisma.booking.findUnique({
    where: {
      id: booking.id,
    },

    include: {
      service: {
        select: {
          id: true,
          name: true,
        },
      },

      package: {
        select: {
          id: true,
          name: true,
          durationMin: true,
        },
      },

      address: {
        select: {
          id: true,
          name: true,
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
        select: {
          id: true,
          userId: true,
          rating: true,
          experience: true,
          bio: true,
          latitude: true,
          longitude: true,
          skill: true,
        },
      },
    },
  });

  if (!finalBooking) {
    throw new Error(
      "Booking was rescheduled successfully, but could not be retrieved.",
    );
  }

  /*
   * If matching found nobody, the booking correctly remains PENDING.
   */
  if (!matchingResult.assigned) {
    return {
      success: true,
      message:
        "Booking rescheduled successfully, but no worker is currently available for the new time.",
      assigned: false,
      workerId: null,
      matchingReason: matchingResult.reason,
      booking: finalBooking,
    };
  }

  /*
   * assignWorkerToBooking() already sends:
   *
   * - WORKER_ASSIGNED to the worker
   * - WORKER_ASSIGNED to the customer
   *
   * Therefore we do not send those notifications again here.
   */
  return {
    success: true,
    message: "Booking rescheduled and worker assigned successfully.",
    assigned: true,
    workerId: matchingResult.workerId,
    distanceKm: matchingResult.distanceKm,
    matchingReason: null,
    booking: finalBooking,
  };
}
