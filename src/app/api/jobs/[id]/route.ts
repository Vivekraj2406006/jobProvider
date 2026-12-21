import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/getCurrentUser";
import { requireWorker } from "@/lib/permissions";
import { assignNearestWorker } from "@/services/assignment.service";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    let user: Awaited<ReturnType<typeof getCurrentUser>>;

    try {
      user = await getCurrentUser(request);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 },
      );
    }

    const { id } = await params;

    const job = await prisma.job.findUnique({
      where: {
        id,
      },
      include: {
        service: {
          select: {
            name: true,
            price: true,
          },
        },
        worker: {
          select: {
            userId: true,
            rating: true,
            experience: true,
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!job) {
      return NextResponse.json(
        {
          success: false,
          message: "Job not found",
        },
        { status: 404 },
      );
    }

    const isCustomerOwner = job.customerId === user.userId;
    const isAssignedWorker = job.worker?.userId === user.userId;
    const isAdmin = user.role === "ADMIN";

    if (!isCustomerOwner && !isAssignedWorker && !isAdmin) {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden",
        },
        { status: 403 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        job,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Get job details error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal server error",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireWorker(request);

    const { id } = await params;

    const worker = await prisma.worker.findUnique({
      where: {
        userId: user.userId,
      },
    });

    if (!worker) {
      return NextResponse.json(
        {
          success: false,
          message: "Worker not found",
        },
        {
          status: 404,
        },
      );
    }

    const job = await prisma.job.findUnique({
      where: {
        id,
      },
    });

    if (!job) {
      return NextResponse.json(
        {
          success: false,
          message: "Job not found",
        },
        {
          status: 404,
        },
      );
    }

    if (job.workerId !== worker.id) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        {
          status: 403,
        },
      );
    }

    await prisma.$transaction([
      prisma.job.update({
        where: {
          id: job.id,
        },
        data: {
          workerId: null,
          status: "OPEN",
        },
      }),

      prisma.worker.update({
        where: {
          id: worker.id,
        },
        data: {
          isAvailable: true,
        },
      }),
    ]);

    await assignNearestWorker(job.id);

    return NextResponse.json({
      success: true,
      message: "Job rejected and reassigned",
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Internal server error",
      },
      {
        status: 500,
      },
    );
  }
}
