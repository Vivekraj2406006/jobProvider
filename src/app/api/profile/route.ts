import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import { prisma } from "@/lib/prisma";

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

const USER_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,

  worker: {
    select: {
      skill: true,
      experience: true,
      bio: true,
      phone: true,
      profileImage: true,

      rating: true,
      completedJobs: true,

      isAvailable: true,

      state: true,
      city: true,
      area: true,
      pincode: true,

      latitude: true,
      longitude: true,
    },
  },
} satisfies Prisma.UserSelect;

export async function GET(request: NextRequest) {
  try {
    let decoded: Awaited<ReturnType<typeof getCurrentUser>>;

    try {
      decoded = await getCurrentUser(request);
    } catch {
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

    const user = await prisma.user.findUnique({
      where: {
        id: decoded.userId,
      },
      select: USER_PROFILE_SELECT,
    });

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "User not found",
        },
        {
          status: 404,
        },
      );
    }

    return NextResponse.json(
      {
        success: true,
        user,
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    console.error("Get profile error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      {
        status: 500,
      },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    let decoded: Awaited<ReturnType<typeof getCurrentUser>>;

    try {
      decoded = await getCurrentUser(request);
    } catch {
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

    if (decoded.role !== "CUSTOMER") {
      return NextResponse.json(
        {
          success: false,
          message: "Access denied. Customer account required.",
        },
        {
          status: 403,
        },
      );
    }

    let body: Record<string, unknown>;

    try {
      const parsed: unknown = await request.json();

      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid request body",
          },
          { status: 400 },
        );
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body",
        },
        { status: 400 },
      );
    }

    // Explicitly whitelist updatable fields; never allow role, id, password, or OTP fields.
    const updateData: {
      name?: string;
      email?: string;
    } = {};

    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      if (typeof body.name !== "string") {
        return NextResponse.json(
          {
            success: false,
            message: "Name must be a string",
          },
          { status: 400 },
        );
      }

      const cleanedName = body.name.trim();

      if (cleanedName.length < 2 || cleanedName.length > 100) {
        return NextResponse.json(
          {
            success: false,
            message: "Name must be between 2 and 100 characters",
          },
          { status: 400 },
        );
      }

      updateData.name = cleanedName;
    }

    if (Object.prototype.hasOwnProperty.call(body, "email")) {
      if (typeof body.email !== "string") {
        return NextResponse.json(
          {
            success: false,
            message: "Email must be a string",
          },
          { status: 400 },
        );
      }

      const cleanedEmail = body.email.trim().toLowerCase();

      if (!EMAIL_REGEX.test(cleanedEmail) || cleanedEmail.length > 254) {
        return NextResponse.json(
          {
            success: false,
            message: "Please provide a valid email address",
          },
          { status: 400 },
        );
      }

      const existingUser = await prisma.user.findUnique({
        where: {
          email: cleanedEmail,
        },
        select: {
          id: true,
        },
      });

      if (existingUser && existingUser.id !== decoded.userId) {
        return NextResponse.json(
          {
            success: false,
            message: "Email is already in use",
          },
          { status: 409 },
        );
      }

      updateData.email = cleanedEmail;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "No valid profile fields provided to update",
        },
        { status: 400 },
      );
    }

    const updatedUser = await prisma.user.update({
      where: {
        id: decoded.userId,
      },
      data: updateData,
      select: USER_PROFILE_SELECT,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Profile updated successfully",
        user: updatedUser,
      },
      { status: 200 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Email is already in use",
        },
        { status: 409 },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "User not found",
        },
        { status: 404 },
      );
    }

    console.error("Update profile error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error",
      },
      { status: 500 },
    );
  }
}
