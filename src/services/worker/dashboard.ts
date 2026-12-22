
import { BookingStatus, JobStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { WorkerDashboardData, ActiveJob, RecentJob } from "@/types/worker";

const ACTIVE_JOB_STATUSES = [
  JobStatus.ACCEPTED,
  JobStatus.ON_THE_WAY,
  JobStatus.ARRIVED,
  JobStatus.IN_PROGRESS,
];

const ACTIVE_BOOKING_STATUSES = [
  BookingStatus.ACCEPTED,
  BookingStatus.ON_THE_WAY,
  BookingStatus.ARRIVED,
  BookingStatus.IN_PROGRESS,
];

export async function getWorkerDashboard(
  userId: string,
): Promise<WorkerDashboardData> {
  const worker = await prisma.worker.findUnique({
    where: {
      userId,
    },
    include: {
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!worker) {
    throw new Error("Worker profile not found.");
  }

  const [
    assignedJobCount,
    assignedBookingCount,
    activeJobCount,
    activeBookingCount,
    completedJobCount,
    completedBookingCount,
    activeJobRecord,
    activeBookingRecord,
    recentJobRecords,
    recentBookingRecords,
  ] = await Promise.all([
    // Legacy jobs awaiting worker acceptance.
    prisma.job.count({
      where: {
        workerId: worker.id,
        status: JobStatus.PENDING_ACCEPTANCE,
      },
    }),

    // New bookings assigned to the worker.
    prisma.booking.count({
      where: {
        workerId: worker.id,
        status: BookingStatus.ASSIGNED,
      },
    }),

    // Legacy jobs currently in progress.
    prisma.job.count({
      where: {
        workerId: worker.id,
        status: {
          in: ACTIVE_JOB_STATUSES,
        },
      },
    }),

    // New bookings currently in progress.
    prisma.booking.count({
      where: {
        workerId: worker.id,
        status: {
          in: ACTIVE_BOOKING_STATUSES,
        },
      },
    }),

    // Completed legacy jobs.
    prisma.job.count({
      where: {
        workerId: worker.id,
        status: JobStatus.COMPLETED,
      },
    }),

    // Completed bookings.
    prisma.booking.count({
      where: {
        workerId: worker.id,
        status: BookingStatus.COMPLETED,
      },
    }),

    // Most recently updated active legacy job.
    prisma.job.findFirst({
      where: {
        workerId: worker.id,
        status: {
          in: ACTIVE_JOB_STATUSES,
        },
      },
      include: {
        customer: {
          select: {
            name: true,
          },
        },
        service: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    }),

    // Most recently updated active booking.
    prisma.booking.findFirst({
      where: {
        workerId: worker.id,
        status: {
          in: ACTIVE_BOOKING_STATUSES,
        },
      },
      include: {
        customer: {
          select: {
            name: true,
          },
        },
        service: {
          select: {
            name: true,
          },
        },
        address: {
          select: {
            addressLine: true,
            area: true,
            city: true,
            state: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    }),

    // Recent legacy job history.
    prisma.job.findMany({
      where: {
        workerId: worker.id,
      },
      include: {
        service: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
      take: 5,
    }),

    // Recent booking history.
    prisma.booking.findMany({
      where: {
        workerId: worker.id,
      },
      include: {
        service: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
      take: 5,
    }),
  ]);

  // Normalize active jobs and bookings into one dashboard format.
  const activeCandidates: Array<{
    updatedAt: Date;
    data: ActiveJob;
  }> = [];

  if (activeJobRecord) {
    activeCandidates.push({
      updatedAt: activeJobRecord.updatedAt,
      data: {
        id: activeJobRecord.id,
        source: "JOB",
        customer: activeJobRecord.customer.name,
        service: activeJobRecord.service.name,
        location: [
          activeJobRecord.area,
          activeJobRecord.city,
          activeJobRecord.state,
        ]
          .filter(Boolean)
          .join(", "),
        budget: activeJobRecord.budget,
        status: activeJobRecord.status,
      },
    });
  }

  if (activeBookingRecord) {
    activeCandidates.push({
      updatedAt: activeBookingRecord.updatedAt,
      data: {
        id: activeBookingRecord.id,
        source: "BOOKING",
        customer: activeBookingRecord.customer.name,
        service: activeBookingRecord.service.name,
        location: [
          activeBookingRecord.address.addressLine,
          activeBookingRecord.address.area,
          activeBookingRecord.address.city,
          activeBookingRecord.address.state,
        ]
          .filter(Boolean)
          .join(", "),
        budget: activeBookingRecord.basePrice,
        status: activeBookingRecord.status,
      },
    });
  }

  activeCandidates.sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  );

  const activeJob = activeCandidates[0]?.data ?? null;

  // Combine the recent Job and Booking histories.
  const recentJobs: RecentJob[] = [
    ...recentJobRecords.map((job) => ({
      id: job.id,
      source: "JOB" as const,
      service: job.service.name,
      amount: job.budget,
      status: job.status,
      date: job.updatedAt.toISOString(),
    })),

    ...recentBookingRecords.map((booking) => ({
      id: booking.id,
      source: "BOOKING" as const,
      service: booking.service.name,
      amount: booking.basePrice,
      status: booking.status,
      date: booking.updatedAt.toISOString(),
    })),
  ]
    .sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime(),
    )
    .slice(0, 5);

  return {
    workerName: worker.user.name,

    stats: {
      assignedJobs: assignedJobCount + assignedBookingCount,
      activeJobs: activeJobCount + activeBookingCount,
      completedJobs: completedJobCount + completedBookingCount,
      rating: worker.rating,
    },

    activeJob,
    recentJobs,
  };
}
