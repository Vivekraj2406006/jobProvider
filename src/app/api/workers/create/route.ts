import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { generateToken, verifyToken } from "@/lib/auth";

interface WorkerCreateBody {
  skills?: unknown;
  experience?: unknown;
  bio?: unknown;
  availability?: unknown;
  state?: unknown;
  city?: unknown;
  area?: unknown;
  pincode?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

function isValidCoordinate(
  latitude: unknown,
  longitude: unknown,
) {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export async function POST(request: NextRequest) {
  try {
    /*
     * ---------------------------------------------------------
     * AUTHENTICATION
     * ---------------------------------------------------------
     */
    const authHeader = request.headers.get("authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 },
      );
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 },
      );
    }

    let decoded: Awaited<ReturnType<typeof verifyToken>>;

    try {
      decoded = await verifyToken(token);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid authentication token",
        },
        { status: 401 },
      );
    }

    if (!decoded.userId) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid authentication token",
        },
        { status: 401 },
      );
    }

    const userId = decoded.userId;

    /*
     * ---------------------------------------------------------
     * REQUEST BODY
     * ---------------------------------------------------------
     */
    let body: WorkerCreateBody;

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

    const {
      skills,
      experience,
      bio,
      availability,
      state,
      city,
      area,
      pincode,
      latitude,
      longitude,
    } = body;

    /*
     * ---------------------------------------------------------
     * SKILLS VALIDATION
     * ---------------------------------------------------------
     */
    if (
      !Array.isArray(skills) ||
      skills.length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "At least one valid skill is required",
        },
        { status: 400 },
      );
    }

    if (skills.length > 20) {
      return NextResponse.json(
        {
          success: false,
          message: "You can provide a maximum of 20 skills",
        },
        { status: 400 },
      );
    }

    const cleanedSkills: string[] = [];

    for (const skill of skills) {
      if (
        typeof skill !== "string" ||
        skill.trim().length === 0 ||
        skill.trim().length > 100
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Each skill must be a valid string of at most 100 characters",
          },
          { status: 400 },
        );
      }

      const cleanedSkill = skill.trim();

      const alreadyExists = cleanedSkills.some(
        (existingSkill) =>
          existingSkill.toLowerCase() ===
          cleanedSkill.toLowerCase(),
      );

      if (!alreadyExists) {
        cleanedSkills.push(cleanedSkill);
      }
    }

    if (cleanedSkills.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "At least one valid skill is required",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * EXPERIENCE VALIDATION
     * ---------------------------------------------------------
     */
    if (
      typeof experience !== "number" ||
      !Number.isFinite(experience) ||
      !Number.isInteger(experience) ||
      experience < 0 ||
      experience > 100
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Experience must be a whole number between 0 and 100",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * AVAILABILITY VALIDATION
     * ---------------------------------------------------------
     */
    if (typeof availability !== "boolean") {
      return NextResponse.json(
        {
          success: false,
          message: "Availability must be a boolean",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * COORDINATE VALIDATION
     * ---------------------------------------------------------
     */
    if (!isValidCoordinate(latitude, longitude)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Valid latitude and longitude are required",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * ADDRESS FIELD VALIDATION
     * ---------------------------------------------------------
     */
    const cleanedState =
      typeof state === "string" ? state.trim() : "";

    const cleanedCity =
      typeof city === "string" ? city.trim() : "";

    const cleanedArea =
      typeof area === "string" ? area.trim() : "";

    const cleanedPincode =
      typeof pincode === "string" ? pincode.trim() : "";

    if (
      !cleanedState ||
      !cleanedCity ||
      !cleanedArea ||
      !cleanedPincode
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "State, city, area and pincode are required",
        },
        { status: 400 },
      );
    }

    if (!/^\d{6}$/.test(cleanedPincode)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid pincode",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * BIO VALIDATION
     * ---------------------------------------------------------
     */
    const cleanedBio =
      typeof bio === "string" ? bio.trim() : null;

    if (cleanedBio && cleanedBio.length > 2000) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Bio cannot be longer than 2000 characters",
        },
        { status: 400 },
      );
    }

    /*
     * ---------------------------------------------------------
     * CHECK EXISTING WORKER
     * ---------------------------------------------------------
     */
    const existingWorker = await prisma.worker.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
      },
    });

    if (existingWorker) {
      return NextResponse.json(
        {
          success: false,
          message: "Worker profile already exists",
        },
        { status: 409 },
      );
    }

    /*
     * ---------------------------------------------------------
     * CREATE WORKER + PROMOTE USER ATOMICALLY
     * ---------------------------------------------------------
     */
    const worker = await prisma.$transaction(
      async (tx) => {
        const createdWorker = await tx.worker.create({
          data: {
            userId,
            skill: cleanedSkills,
            experience,
            bio: cleanedBio,
            isAvailable: availability,
            state: cleanedState,
            city: cleanedCity,
            area: cleanedArea,
            pincode: cleanedPincode,
            latitude: latitude as number,
            longitude: longitude as number,
          },
        });

        await tx.user.update({
          where: {
            id: userId,
          },
          data: {
            role: "WORKER",
          },
        });

        return createdWorker;
      },
    );

    /*
     * ---------------------------------------------------------
     * GENERATE WORKER TOKEN
     * ---------------------------------------------------------
     */
    const newToken = await generateToken(
      userId,
      "WORKER",
    );

    return NextResponse.json(
      {
        success: true,
        message: "Worker profile created successfully",
        token: newToken,
        worker,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Worker creation error:", error);

    return NextResponse.json(
      { 
        success: false,
        message: "Internal server error",
      },
      { status: 500 },
    );
  }
}
