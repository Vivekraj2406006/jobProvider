import { BookingStatus, JobStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";

const EARNINGS_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getKolkataDateParts(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: EARNINGS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);

  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
}

function startOfKolkataDay(year: number, month: number, day: number) {
  // Asia/Kolkata is fixed at UTC+05:30 with no daylight saving time.
  return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MS);
}

export async function getWorkerEarnings(userId: string) {
  const worker = await prisma.worker.findUnique({
    where: {
      userId,
    },
  });

  if (!worker) {
    throw new Error("Worker profile not found.");
  }

  const [completedJobs, completedBookings] = await Promise.all([
    prisma.job.findMany({
      where: {
        workerId: worker.id,
        status: JobStatus.COMPLETED,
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
    }),

    prisma.booking.findMany({
      where: {
        workerId: worker.id,
        status: BookingStatus.COMPLETED,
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
      orderBy: {
        updatedAt: "desc",
      },
    }),
  ]);

  const completedWork = [
    ...completedJobs.map((job) => ({
      id: job.id,
      source: "JOB" as const,
      description: job.description || job.service.name,
      budget: job.budget,
      updatedAt: job.updatedAt,
    })),

    ...completedBookings.map((booking) => ({
      id: booking.id,
      source: "BOOKING" as const,
      description:
        booking.notes?.trim() ||
        `${booking.service.name} - ${booking.package.name}`,
      budget: booking.basePrice,
      updatedAt: booking.updatedAt,
    })),
  ].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  const { year, month, day } = getKolkataDateParts(new Date());

  const today = startOfKolkataDay(year, month, day);

  // Rolling 7 calendar days in Asia/Kolkata including today.
  const week = startOfKolkataDay(year, month, day - 6);

  const monthStart = startOfKolkataDay(year, month, 1);

  const totalEarnings = completedWork.reduce(
    (sum, item) => sum + item.budget,
    0,
  );

  const todayEarnings = completedWork
    .filter((item) => item.updatedAt >= today)
    .reduce((sum, item) => sum + item.budget, 0);

  const weeklyEarnings = completedWork
    .filter((item) => item.updatedAt >= week)
    .reduce((sum, item) => sum + item.budget, 0);

  const monthlyEarnings = completedWork
    .filter((item) => item.updatedAt >= monthStart)
    .reduce((sum, item) => sum + item.budget, 0);

  const totalJobs = completedWork.length;

  const jobs = completedWork.map((item) => ({
    id: item.id,
    source: item.source,
    description: item.description,
    budget: item.budget,
    updatedAt: item.updatedAt.toISOString(),
  }));

  return {
    totalEarnings,
    todayEarnings,
    weeklyEarnings,
    monthlyEarnings,
    totalJobs,
    averagePerJob: totalJobs === 0 ? 0 : Math.round(totalEarnings / totalJobs),
    jobs,
  };
}
