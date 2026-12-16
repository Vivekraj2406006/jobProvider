import { BookingStatus, NotificationType } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { assignWorkerToBooking } from "@/services/booking/matching";
import { createNotification } from "@/services/notification.service";

export type BookingAction =
  | "accept"
  | "reject"
  | "startJourney"
  | "markArrived"
  | "startWork"
  | "complete";

const BOOKING_TRANSITIONS: Record<
  BookingStatus,
  Partial<Record<BookingAction, BookingStatus>>
> = {
  PENDING: {},

  ASSIGNED: {
    accept: "ACCEPTED",
    reject: "REJECTED",
  },

  ACCEPTED: {
    startJourney: "ON_THE_WAY",
  },

  ON_THE_WAY: {
    markArrived: "ARRIVED",
  },

  ARRIVED: {
    startWork: "IN_PROGRESS",
  },

  IN_PROGRESS: {
    complete: "COMPLETED",
  },

  COMPLETED: {},
  CANCELLED: {},
  REJECTED: {},
};

function isBookingAction(value: unknown): value is BookingAction {
  return (
    value === "accept" ||
    value === "reject" ||
    value === "startJourney" ||
    value === "markArrived" ||
    value === "startWork" ||
    value === "complete"
  );
}

/**
 * Notifications are useful but should never cause an already-successful
 * booking status transition to fail.
 *
 * Therefore notification failures are logged and ignored.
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
    console.error("Failed to create booking notification:", error);
  }
}

export async function updateBookingStatus(
  workerUserId: string,
  bookingId: string,
  action: BookingAction,
) {
  if (!isBookingAction(action)) {
    throw new Error("Invalid booking action.");
  }

  const worker = await prisma.worker.findUnique({
    where: {
      userId: workerUserId,
    },
  });

  if (!worker) {
    throw new Error("Worker not found.");
  }

  const booking = await prisma.booking.findUnique({
    where: {
      id: bookingId,
    },
    include: {
      service: {
        select: {
          name: true,
        },
      },
      package: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!booking) {
    throw new Error("Booking not found.");
  }

  if (booking.workerId !== worker.id) {
    throw new Error("This booking is not assigned to you.");
  }

  const nextStatus = BOOKING_TRANSITIONS[booking.status]?.[action];

  if (!nextStatus) {
    throw new Error(
      `Cannot perform "${action}" when booking is "${booking.status}".`,
    );
  }

  /*
   * Rejection is handled separately because:
   *
   * 1. The worker attempt must be permanently marked REJECTED.
   * 2. The booking must be released.
   * 3. The booking must immediately be rematched.
   */
  if (action === "reject") {
    return rejectAndRematch(worker.id, booking.id, booking.customerId);
  }

  const updatedBooking = await prisma.$transaction(async (tx) => {
    /*
     * Atomic state transition.
     *
     * The booking must still have:
     * - this worker assigned
     * - the original status
     */
    const result = await tx.booking.updateMany({
      where: {
        id: booking.id,
        workerId: worker.id,
        status: booking.status,
      },
      data: {
        status: nextStatus,
      },
    });

    if (result.count === 0) {
      throw new Error(
        "Booking was already updated. Please refresh and try again.",
      );
    }

    /*
     * When the worker accepts the booking, persist that
     * acceptance in BookingWorkerAttempt.
     */
    if (action === "accept") {
      const attempt = await tx.bookingWorkerAttempt.updateMany({
        where: {
          bookingId: booking.id,
          workerId: worker.id,
          status: "ASSIGNED",
        },
        data: {
          status: "ACCEPTED",
        },
      });

      /*
       * If the attempt record is missing or already has a different
       * status, do not silently pretend the acceptance was recorded.
       */
      if (attempt.count === 0) {
        throw new Error("Worker assignment history could not be updated.");
      }
    }

    /*
     * Completing a booking also increments the worker's completedJobs.
     */
    if (nextStatus === "COMPLETED") {
      await tx.worker.update({
        where: {
          id: worker.id,
        },
        data: {
          completedJobs: {
            increment: 1,
          },
        },
      });
    }

    return tx.booking.findUnique({
      where: {
        id: booking.id,
      },
    });
  });

  if (!updatedBooking) {
    throw new Error("Booking could not be found after update.");
  }

  /*
   * Create customer notifications only after the booking transition
   * has successfully completed.
   */
  switch (nextStatus) {
    case "ACCEPTED":
      await safelyCreateNotification({
        userId: booking.customerId,
        bookingId: booking.id,
        type: NotificationType.WORKER_ACCEPTED,
        title: "Worker accepted your booking",
        message: `Your ${booking.service.name} booking has been accepted by the assigned worker.`,
      });
      break;

    case "ON_THE_WAY":
      await safelyCreateNotification({
        userId: booking.customerId,
        bookingId: booking.id,
        type: NotificationType.WORKER_ON_THE_WAY,
        title: "Your worker is on the way",
        message: `Your ${booking.service.name} worker has started the journey to your location.`,
      });
      break;

    case "ARRIVED":
      await safelyCreateNotification({
        userId: booking.customerId,
        bookingId: booking.id,
        type: NotificationType.WORKER_ARRIVED,
        title: "Your worker has arrived",
        message: `Your ${booking.service.name} worker has arrived at the service location.`,
      });
      break;

    case "IN_PROGRESS":
      await safelyCreateNotification({
        userId: booking.customerId,
        bookingId: booking.id,
        type: NotificationType.SERVICE_STARTED,
        title: "Service has started",
        message: `Your ${booking.service.name} service is now in progress.`,
      });
      break;

    case "COMPLETED":
      await safelyCreateNotification({
        userId: booking.customerId,
        bookingId: booking.id,
        type: NotificationType.BOOKING_COMPLETED,
        title: "Booking completed",
        message: `Your ${booking.service.name} booking has been completed successfully.`,
      });
      break;

    default:
      break;
  }

  return updatedBooking;
}

async function rejectAndRematch(
  workerId: string,
  bookingId: string,
  customerId: string,
) {
  /*
   * First persist the rejection and release the booking atomically.
   *
   * The attempt history remains even after Booking.workerId becomes null.
   */
  const releasedBooking = await prisma.$transaction(async (tx) => {
    /*
     * Mark this worker's assignment attempt as REJECTED.
     */
    const attempt = await tx.bookingWorkerAttempt.updateMany({
      where: {
        bookingId,
        workerId,
        status: "ASSIGNED",
      },
      data: {
        status: "REJECTED",
      },
    });

    /*
     * The worker must have an ASSIGNED attempt.
     * Otherwise something is inconsistent in the booking history.
     */
    if (attempt.count === 0) {
      throw new Error(
        "Worker assignment history could not be updated for rejection.",
      );
    }

    /*
     * Release the booking.
     *
     * IMPORTANT:
     *
     * The booking becomes PENDING, but the rejection record above
     * permanently remembers that this worker already rejected it.
     */
    const result = await tx.booking.updateMany({
      where: {
        id: bookingId,
        workerId,
        status: "ASSIGNED",
      },
      data: {
        workerId: null,
        status: "PENDING",
      },
    });

    if (result.count === 0) {
      throw new Error(
        "Booking was already updated. Please refresh and try again.",
      );
    }

    return tx.booking.findUnique({
      where: {
        id: bookingId,
      },
      include: {
        service: {
          select: {
            name: true,
          },
        },
      },
    });
  });

  if (!releasedBooking) {
    throw new Error("Booking could not be released for rematching.");
  }

  /*
   * Notify the customer that the previously assigned worker rejected
   * the booking.
   */
  await safelyCreateNotification({
    userId: customerId,
    bookingId,
    type: NotificationType.BOOKING_REJECTED,
    title: "Worker declined your booking",
    message: `The previously assigned worker could not accept your ${releasedBooking.service.name} booking. We are finding another worker.`,
  });

  /*
   * Find another worker.
   *
   * The matcher checks BookingWorkerAttempt directly, so the rejected
   * worker remains excluded even without an in-memory exclusion list.
   */
  const matchingResult = await assignWorkerToBooking(bookingId, [workerId]);

  /*
   * No replacement worker found.
   *
   * Leave the booking PENDING so it can be matched later.
   */
  if (!matchingResult.assigned) {
    return {
      ...releasedBooking,
      workerId: null,
      status: "PENDING" as const,
    };
  }

  /*
   * A new worker was successfully assigned.
   */
  const rematchedBooking = matchingResult.booking;

  if (!rematchedBooking) {
    throw new Error(
      "Booking was assigned successfully, but the updated booking could not be found.",
    );
  }

  await safelyCreateNotification({
    userId: customerId,
    bookingId,
    type: NotificationType.BOOKING_REMATCHED,
    title: "A new worker has been assigned",
    message: `We found another worker for your ${releasedBooking.service.name} booking.`,
  });

  return rematchedBooking;

}
