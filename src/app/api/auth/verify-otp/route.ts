import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

interface VerifyOtpBody {
  email?: unknown;
  otp?: unknown;
}

function isValidEmail(value: string) {
  return /^\S+@\S+\.\S+$/.test(value);
}

export async function POST(request: NextRequest) {
  try {
    let body: VerifyOtpBody;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body",
        },
        {
          status: 400,
        },
      );
    }

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const otp =
      typeof body.otp === "string"
        ? body.otp.trim()
        : "";

    if (!email || !otp) {
      return NextResponse.json(
        {
          success: false,
          message: "Email and OTP are required",
        },
        {
          status: 400,
        },
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a valid email address",
        },
        {
          status: 400,
        },
      );
    }

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          success: false,
          message: "OTP must be a 6-digit number",
        },
        {
          status: 400,
        },
      );
    }

    const user = await prisma.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
        otp: true,
        otpExpiry: true,
      },
    });

    /*
     * Do not reveal whether the email belongs to an account.
     */
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid OTP",
        },
        {
          status: 400,
        },
      );
    }

    if (!user.otp || !user.otpExpiry) {
      return NextResponse.json(
        {
          success: false,
          message: "No valid OTP found. Please request a new OTP.",
        },
        {
          status: 400,
        },
      );
    }

    if (user.otpExpiry.getTime() <= Date.now()) {
      /*
       * Clean up the expired OTP.
       */
      await prisma.user.update({
        where: {
          id: user.id,
        },
        data: {
          otp: null,
          otpExpiry: null,
        },
      });

      return NextResponse.json(
        {
          success: false,
          message: "OTP expired",
        },
        {
          status: 400,
        },
      );
    }

    if (otp !== user.otp) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid OTP",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * IMPORTANT:
     *
     * Do NOT delete the OTP here.
     *
     * The reset-password endpoint will verify the same OTP
     * and consume it only when the password is actually changed.
     */
    return NextResponse.json(
      {
        success: true,
        message: "OTP verified successfully",
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    console.error("Verify OTP Error:", error);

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
