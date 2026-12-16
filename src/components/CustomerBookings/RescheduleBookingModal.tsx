"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Loader2,
  X,
} from "lucide-react";

interface RescheduleBookingModalProps {
  open: boolean;
  bookingId: string;
  bookingDate: string;
  bookingStartTime: string;
  onClose: () => void;
  onSuccess?: () => void | Promise<void>;
}

function getTodayInIndia() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(new Date());
}

function getCurrentTimeInIndia() {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date());

  const hour =
    parts.find((part) => part.type === "hour")?.value ?? "00";

  const minute =
    parts.find((part) => part.type === "minute")?.value ?? "00";

  return `${hour}:${minute}`;
}

function getDateInIndia(value: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(new Date(value));
}

function getTimeInIndia(value: string) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date(value));

  const hour =
    parts.find((part) => part.type === "hour")?.value ?? "00";

  const minute =
    parts.find((part) => part.type === "minute")?.value ?? "00";

  return `${hour}:${minute}`;
}

function formatReadableDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function formatReadableTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

export default function RescheduleBookingModal({
  open,
  bookingId,
  bookingDate,
  bookingStartTime,
  onClose,
  onSuccess,
}: RescheduleBookingModalProps) {
  const today = useMemo(() => getTodayInIndia(), []);

  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    setSelectedDate(getDateInIndia(bookingDate));
    setSelectedTime(getTimeInIndia(bookingStartTime));
    setError(null);
    setSuccessMessage(null);
    setSubmitting(false);
  }, [open, bookingDate, bookingStartTime]);

  if (!open) {
    return null;
  }

  const minTime =
    selectedDate === today ? getCurrentTimeInIndia() : undefined;

  async function handleSubmit() {
    if (submitting) {
      return;
    }

    setError(null);
    setSuccessMessage(null);

    if (!selectedDate) {
      setError("Please select a date.");
      return;
    }

    if (!selectedTime) {
      setError("Please select a time.");
      return;
    }

    if (selectedDate < today) {
      setError("Please select today or a future date.");
      return;
    }

    if (
      selectedDate === today &&
      minTime &&
      selectedTime <= minTime
    ) {
      setError("Please select a future time.");
      return;
    }

    try {
      setSubmitting(true);

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error(
          "Your session has expired. Please log in again.",
        );
      }

      const response = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "reschedule",
          date: selectedDate,
          startTime: selectedTime,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message || "Failed to reschedule booking.",
        );
      }

      if (data.assigned) {
        setSuccessMessage(
          "Booking rescheduled successfully and a worker has been assigned.",
        );
      } else {
        setSuccessMessage(
          "Booking rescheduled successfully. We are finding a suitable worker for the new time.",
        );
      }

      if (onSuccess) {
        window.setTimeout(() => {
          void onSuccess();
        }, 700);
      }
    } catch (submitError) {
      console.error(
        "Failed to reschedule booking:",
        submitError,
      );

      setError(
        submitError instanceof Error
          ? submitError.message
          : "Failed to reschedule booking.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reschedule-booking-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#edf6f2] text-[#146356]">
              <CalendarClock className="h-5 w-5" />
            </div>

            <div>
              <h2
                id="reschedule-booking-title"
                className="text-lg font-bold text-[#10201b]"
              >
                Reschedule booking
              </h2>

              <p className="mt-1 text-sm leading-6 text-[#71817b]">
                Choose a new date and time for your service.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Close reschedule dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 rounded-2xl bg-[#f5f8f6] p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#7a8982]">
            Current booking
          </p>

          <p className="mt-1 font-semibold text-[#273730]">
            {formatReadableDate(bookingDate)}
          </p>

          <p className="mt-1 text-sm text-[#71817b]">
            {formatReadableTime(bookingStartTime)}
          </p>
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="reschedule-date"
              className="text-sm font-semibold text-[#273730]"
            >
              New date
            </label>

            <div className="relative mt-2">
              <CalendarClock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a8982]" />

              <input
                id="reschedule-date"
                type="date"
                value={selectedDate}
                min={today}
                onChange={(event) => {
                  setSelectedDate(event.target.value);
                  setError(null);
                  setSuccessMessage(null);
                }}
                disabled={submitting}
                className="w-full rounded-xl border border-[#dfe8e3] bg-[#fbfcfb] py-3 pl-10 pr-4 text-sm text-[#273730] outline-none transition focus:border-[#146356] focus:bg-white focus:ring-2 focus:ring-[#146356]/10 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="reschedule-time"
              className="text-sm font-semibold text-[#273730]"
            >
              New start time
            </label>

            <div className="relative mt-2">
              <Clock3 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a8982]" />

              <input
                id="reschedule-time"
                type="time"
                value={selectedTime}
                min={minTime}
                onChange={(event) => {
                  setSelectedTime(event.target.value);
                  setError(null);
                  setSuccessMessage(null);
                }}
                disabled={submitting}
                className="w-full rounded-xl border border-[#dfe8e3] bg-[#fbfcfb] py-3 pl-10 pr-4 text-sm text-[#273730] outline-none transition focus:border-[#146356] focus:bg-white focus:ring-2 focus:ring-[#146356]/10 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            <p className="mt-2 text-xs leading-5 text-[#8a9691]">
              The booking duration will remain unchanged.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

              <p className="text-sm leading-5 text-red-700">
                {error}
              </p>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="mt-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />

              <p className="text-sm leading-5 text-green-700">
                {successMessage}
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Keep Current Time
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={
              submitting ||
              !selectedDate ||
              !selectedTime ||
              Boolean(successMessage)
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#146356] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#0f5146] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Rescheduling...
              </>
            ) : (
              <>
                <CalendarClock className="h-4 w-4" />
                Reschedule Booking
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
