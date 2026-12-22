import { BookingStatus, JobStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const [
      workers,
      completedJobCount,
      completedBookingCount,
      services,
    ] = await Promise.all([
      prisma.worker.count({
        where: {
          isAvailable: true,
        },
      }),

      prisma.job.count({
        where: {
          status: JobStatus.COMPLETED,
        },
      }),

      prisma.booking.count({
        where: {
          status: BookingStatus.COMPLETED,
        },
      }),

      prisma.service.findMany({
        where: {
          isActive: true,
        },
        take: 6,
        orderBy: {
          createdAt: "desc",
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      workers,
      completedJobs: completedJobCount + completedBookingCount,
      services,
      rating: 4.8,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
      },
      {
        status: 500,
      }
    );
  }
}
