import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";

interface ResetPasswordBody {
  email?: unknown;
  otp?: unknown;
  password?: unknown;
}

function isValidEmail(value: string) {
  return /^\S+@\S+\.\S+$/.test(value);
}

export async function POST(request: NextRequest) {
  try {
    let body: ResetPasswordBody;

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

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    /*
     * ---------------------------------------------------------
     * BASIC VALIDATION
     * ---------------------------------------------------------
     */
    if (!email || !otp || !password) {
      return NextResponse.json(
        {
          success: false,
          message: "Email, OTP and password are required",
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

    if (password.length < 6) {
      return NextResponse.json(
        {
          success: false,
          message: "Password must be at least 6 characters",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * ---------------------------------------------------------
     * FIND USER
     * ---------------------------------------------------------
     */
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
     * Do not allow password reset without an existing account.
     */
    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid reset request",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * ---------------------------------------------------------
     * VERIFY OTP
     * ---------------------------------------------------------
     */
    if (!user.otp || !user.otpExpiry) {
      return NextResponse.json(
        {
          success: false,
          message:
            "No valid OTP found. Please request a new OTP.",
        },
        {
          status: 400,
        },
      );
    }

    if (user.otpExpiry.getTime() <= Date.now()) {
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
          message: "OTP expired. Please request a new OTP.",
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
     * ---------------------------------------------------------
     * HASH NEW PASSWORD
     * ---------------------------------------------------------
     */
    const hashedPassword = await hashPassword(password);

    /*
     * ---------------------------------------------------------
     * RESET PASSWORD + CONSUME OTP ATOMICALLY
     * ---------------------------------------------------------
     */
    const updatedUser = await prisma.$transaction(async (tx) => {
      /*
       * Check the OTP one more time inside the transaction.
       *
       * This prevents a stale request from resetting a password
       * after the OTP has already been consumed.
       */
      const currentUser = await tx.user.findUnique({
        where: {
          id: user.id,
        },
        select: {
          id: true,
          otp: true,
          otpExpiry: true,
        },
      });

      if (
        !currentUser ||
        currentUser.otp !== otp ||
        !currentUser.otpExpiry ||
        currentUser.otpExpiry.getTime() <= Date.now()
      ) {
        throw new Error("OTP_NO_LONGER_VALID");
      }

      return tx.user.update({
        where: {
          id: user.id,
        },
        data: {
          password: hashedPassword,
          otp: null,
          otpExpiry: null,
        },
        select: {
          id: true,
        },
      });
    });

    if (!updatedUser) {
      return NextResponse.json(
        {
          success: false,
          message: "Failed to reset password",
        },
        {
          status: 500,
        },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Password reset successfully",
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "OTP_NO_LONGER_VALID"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "This OTP is no longer valid. Please request a new OTP.",
        },
        {
          status: 409,
        },
      );
    }

    console.error("Reset Password Error:", error);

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
