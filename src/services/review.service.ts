import { prisma } from "@/lib/prisma";

interface CreateReviewInput {
  bookingId: string;
  customerId: string;
  rating: number;
  comment?: string | null;
}

export async function createReview(input: CreateReviewInput) {
  const { bookingId, customerId, rating, comment } = input;

  // Validate rating
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Rating must be an integer between 1 and 5.");
  }

  // Find booking and verify ownership/status
  const booking = await prisma.booking.findUnique({
    where: {
      id: bookingId,
    },
    include: {
      worker: true,
      service: {
        select: {
          name: true,
        },
      },
      review: true,
    },
  });

  if (!booking) {
    throw new Error("Booking not found.");
  }

  // Only the customer who owns the booking can review it
  if (booking.customerId !== customerId) {
    throw new Error("You are not allowed to review this booking.");
  }

  // Only completed bookings can be reviewed
  if (booking.status !== "COMPLETED") {
    throw new Error(
      "You can only review a booking after the service is completed.",
    );
  }

  // A completed booking must have a worker
  if (!booking.workerId || !booking.worker) {
    throw new Error("This booking does not have an assigned worker.");
  }

  // One review per booking
  if (booking.review) {
    throw new Error("This booking has already been reviewed.");
  }

  const cleanedComment =
    typeof comment === "string"
      ? comment.trim() || null
      : null;

  /*
   * Create the review and recalculate the worker rating
   * inside one transaction.
   */
  const result = await prisma.$transaction(async (tx) => {
    const review = await tx.review.create({
      data: {
        bookingId,
        customerId,
        workerId: booking.workerId!,
        rating,
        comment: cleanedComment,
      },
    });

    const aggregate = await tx.review.aggregate({
      where: {
        workerId: booking.workerId!,
      },
      _avg: {
        rating: true,
      },
      _count: {
        rating: true,
      },
    });

    const averageRating = aggregate._avg.rating ?? 0;

    const updatedWorker = await tx.worker.update({
      where: {
        id: booking.workerId!,
      },
      data: {
        rating: Number(averageRating.toFixed(1)),
      },
    });

    return {
      review,
      workerRating: updatedWorker.rating,
      reviewCount: aggregate._count.rating,
    };
  });

  return result;
}

export async function getBookingReview(
  bookingId: string,
  customerId: string,
) {
  const booking = await prisma.booking.findUnique({
    where: {
      id: bookingId,
    },
    select: {
      customerId: true,
      review: {
        include: {
          worker: {
            select: {
              id: true,
              rating: true,
            },
          },
        },
      },
    },
  });

  if (!booking) {
    throw new Error("Booking not found.");
  }

  if (booking.customerId !== customerId) {
    throw new Error(
      "You are not allowed to view this booking review.",
    );
  }

  return booking.review;
}

export async function getWorkerReviews(workerId: string) {
  return prisma.review.findMany({
    where: {
      workerId,
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
}
