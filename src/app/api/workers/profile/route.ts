import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/getCurrentUser";
import { prisma } from "@/lib/prisma";
import {
  getWorkerProfile,
  updateWorkerProfile,
  type UpdateWorkerProfileInput,
} from "@/services/worker/profile";

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
const PINCODE_REGEX = /^\d{6}$/;
const PHONE_FORMAT_REGEX = /^\+?[\d\s\-()]+$/;
const MAX_SKILLS = 20;
const MAX_SKILL_LENGTH = 100;
const MAX_BIO_LENGTH = 2000;
const MAX_LOCATION_LENGTH = 100;

function hasOwn(obj: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function parseOptionalText(
  value: unknown,
  fieldLabel: string,
  maxLength: number,
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value === null) {
    return { ok: true, value: null };
  }

  if (typeof value !== "string") {
    return { ok: false, message: `${fieldLabel} must be a string` };
  }

  const cleaned = value.trim();

  if (cleaned.length === 0) {
    return { ok: true, value: null };
  }

  if (cleaned.length > maxLength) {
    return {
      ok: false,
      message: `${fieldLabel} cannot be longer than ${maxLength} characters`,
    };
  }

  return { ok: true, value: cleaned };
}

function parseSkills(
  value: unknown,
): { ok: true; value: string[] } | { ok: false; message: string } {
  if (!Array.isArray(value)) {
    return { ok: false, message: "Skills must be an array" };
  }

  if (value.length > MAX_SKILLS) {
    return {
      ok: false,
      message: `You can provide a maximum of ${MAX_SKILLS} skills`,
    };
  }

  const cleanedSkills: string[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (typeof item !== "string") {
      return { ok: false, message: "Each skill must be a string" };
    }

    const normalized = item.trim().replace(/\s+/g, " ");

    if (normalized.length === 0 || normalized.length > MAX_SKILL_LENGTH) {
      return {
        ok: false,
        message: `Each skill must be between 1 and ${MAX_SKILL_LENGTH} characters`,
      };
    }

    const key = normalized.toLowerCase();

    if (!seen.has(key)) {
      seen.add(key);
      cleanedSkills.push(normalized);
    }
  }

  return { ok: true, value: cleanedSkills };
}

export async function GET(request: NextRequest) {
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
        {
          status: 401,
        },
      );
    }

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

export async function PATCH(request: NextRequest) {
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
        {
          status: 401,
        },
      );
    }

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

    // Explicitly whitelist editable fields; rating, completedJobs, role, isAvailable,
    // profileImage, userId, id, password, and OTP fields cannot be modified here.
    const userUpdates: NonNullable<UpdateWorkerProfileInput["user"]> = {};
    const workerUpdates: NonNullable<UpdateWorkerProfileInput["worker"]> = {};

    if (hasOwn(body, "name")) {
      if (typeof body.name !== "string") {
        return NextResponse.json(
          { success: false, message: "Name must be a string" },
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

      userUpdates.name = cleanedName;
    }

    if (hasOwn(body, "email")) {
      if (typeof body.email !== "string") {
        return NextResponse.json(
          { success: false, message: "Email must be a string" },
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

      if (existingUser && existingUser.id !== user.userId) {
        return NextResponse.json(
          {
            success: false,
            message: "Email is already in use",
          },
          { status: 409 },
        );
      }

      userUpdates.email = cleanedEmail;
    }

    if (hasOwn(body, "phone")) {
      const result = parseOptionalText(body.phone, "Phone number", 20);

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: 400 },
        );
      }

      if (result.value !== null) {
        const digitsOnly = result.value.replace(/\D/g, "");

        if (
          !PHONE_FORMAT_REGEX.test(result.value) ||
          digitsOnly.length < 10 ||
          digitsOnly.length > 15
        ) {
          return NextResponse.json(
            {
              success: false,
              message: "Please provide a valid phone number (10 to 15 digits)",
            },
            { status: 400 },
          );
        }
      }

      workerUpdates.phone = result.value;
    }

    if (hasOwn(body, "bio")) {
      const result = parseOptionalText(body.bio, "Bio", MAX_BIO_LENGTH);

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: 400 },
        );
      }

      workerUpdates.bio = result.value;
    }

    if (hasOwn(body, "experience")) {
      if (
        typeof body.experience !== "number" ||
        !Number.isFinite(body.experience) ||
        !Number.isInteger(body.experience) ||
        body.experience < 0 ||
        body.experience > 100
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Experience must be a whole number between 0 and 100",
          },
          { status: 400 },
        );
      }

      workerUpdates.experience = body.experience;
    }

    if (hasOwn(body, "skill")) {
      const result = parseSkills(body.skill);

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: 400 },
        );
      }

      workerUpdates.skill = result.value;
    }

    for (const [key, label] of [
      ["area", "Area"],
      ["city", "City"],
      ["state", "State"],
    ] as const) {
      if (hasOwn(body, key)) {
        const result = parseOptionalText(body[key], label, MAX_LOCATION_LENGTH);

        if (!result.ok) {
          return NextResponse.json(
            { success: false, message: result.message },
            { status: 400 },
          );
        }

        workerUpdates[key] = result.value;
      }
    }

    if (hasOwn(body, "pincode")) {
      const result = parseOptionalText(body.pincode, "Pincode", 6);

      if (!result.ok) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: 400 },
        );
      }

      if (result.value !== null && !PINCODE_REGEX.test(result.value)) {
        return NextResponse.json(
          {
            success: false,
            message: "Pincode must be a 6-digit number",
          },
          { status: 400 },
        );
      }

      workerUpdates.pincode = result.value;
    }

    const hasLat = hasOwn(body, "latitude");
    const hasLng = hasOwn(body, "longitude");

    if (hasLat || hasLng) {
      if (!hasLat || !hasLng) {
        return NextResponse.json(
          {
            success: false,
            message: "Both latitude and longitude must be provided together",
          },
          { status: 400 },
        );
      }

      if (body.latitude === null && body.longitude === null) {
        workerUpdates.latitude = null;
        workerUpdates.longitude = null;
      } else if (
        typeof body.latitude === "number" &&
        typeof body.longitude === "number" &&
        Number.isFinite(body.latitude) &&
        Number.isFinite(body.longitude) &&
        body.latitude >= -90 &&
        body.latitude <= 90 &&
        body.longitude >= -180 &&
        body.longitude <= 180
      ) {
        workerUpdates.latitude = body.latitude;
        workerUpdates.longitude = body.longitude;
      } else {
        return NextResponse.json(
          {
            success: false,
            message: "Valid latitude and longitude are required",
          },
          { status: 400 },
        );
      }
    }

    if (
      Object.keys(userUpdates).length === 0 &&
      Object.keys(workerUpdates).length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "No valid profile fields provided to update",
        },
        { status: 400 },
      );
    }

    const profile = await updateWorkerProfile(user.userId, {
      user: userUpdates,
      worker: workerUpdates,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Worker profile updated successfully.",
        profile,
      },
      { status: 200 },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Worker profile not found."
    ) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: 404 },
      );
    }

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

    console.error("Update worker profile error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update worker profile.",
      },
      { status: 500 },
    );
  }
}
