"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Loader2,
  MapPin,
  Phone,
  Receipt,
  Send,
  Star,
  UserRound,
  X,
} from "lucide-react";

import BookingStatusTimeline from "@/components/CustomerBookings/BookingStatusTimeline";
import RescheduleBookingModal from "./RescheduleBookingModal";

import type { CustomerBooking } from "@/types/customerBooking";

const CustomerLiveTrackingMap = dynamic(
  () => import("./CustomerLiveTrackingMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] items-center justify-center rounded-2xl border border-gray-200 bg-white text-sm text-gray-500">
        Loading live map...
      </div>
    ),
  },
);

interface CustomerBookingDetailsProps {
  booking: CustomerBooking;
  cancelling?: boolean;
  cancelError?: string | null;
  onCancel?: () => Promise<unknown>;
}

interface BookingReview {
  id: string;
  bookingId: string;
  customerId: string;
  workerId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

function getStatusLabel(status: CustomerBooking["status"]) {
  return status
    .toLowerCase()
    .replace(/\_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function canCustomerCancel(status: CustomerBooking["status"]) {
  return (
    status === "PENDING" ||
    status === "ASSIGNED" ||
    status === "ACCEPTED"
  );
}

function canCustomerReschedule(status: CustomerBooking["status"]) {
  return (
    status === "PENDING" ||
    status === "ASSIGNED" ||
    status === "ACCEPTED"
  );
}

export default function CustomerBookingDetails({
  booking,
  cancelling = false,
  cancelError = null,
  onCancel,
}: CustomerBookingDetailsProps) {
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] =
    useState(false);

  /*
   * Review state
   */
  const [review, setReview] = useState<BookingReview | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const [selectedRating, setSelectedRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");

  const isCancellable = canCustomerCancel(booking.status);
  const isReschedulable = canCustomerReschedule(booking.status);

  const hasWorkerLocation =
    booking.worker !== null &&
    typeof booking.worker.latitude === "number" &&
    typeof booking.worker.longitude === "number";

  const hasCustomerLocation =
    typeof booking.address.latitude === "number" &&
    typeof booking.address.longitude === "number";

  /*
   * A review can only exist after the booking is completed.
   */
  const canReview =
    booking.status === "COMPLETED" &&
    booking.worker !== null;

  /*
   * Load an existing review when the booking is completed.
   */
  useEffect(() => {
    let cancelled = false;

    async function loadReview() {
      if (!canReview) {
        setReview(null);
        setReviewLoading(false);
        return;
      }

      const token = localStorage.getItem("token");

      if (!token) {
        setReviewLoading(false);
        return;
      }

      try {
        setReviewLoading(true);
        setReviewError(null);

        const response = await fetch(
          `/api/reviews/${booking.id}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          },
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.message || "Failed to load review.",
          );
        }

        if (cancelled) {
          return;
        }

        if (data?.review) {
          setReview(data.review);
          setSelectedRating(data.review.rating);
          setReviewComment(data.review.comment || "");
        } else {
          setReview(null);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error("Failed to load booking review:", error);

        setReviewError(
          error instanceof Error
            ? error.message
            : "Failed to load review.",
        );
      } finally {
        if (!cancelled) {
          setReviewLoading(false);
        }
      }
    }

    void loadReview();

    return () => {
      cancelled = true;
    };
  }, [booking.id, canReview]);

  async function handleConfirmCancel() {
    if (!onCancel || cancelling) {
      return;
    }

    const result = await onCancel();

    if (result) {
      setShowCancelModal(false);
    }
  }

  async function handleSubmitReview() {
    if (reviewSubmitting) {
      return;
    }

    if (!canReview) {
      setReviewError(
        "You can only review a completed booking.",
      );
      return;
    }

    if (!selectedRating) {
      setReviewError("Please select a rating from 1 to 5.");
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      setReviewError(
        "Your session has expired. Please log in again.",
      );
      return;
    }

    try {
      setReviewSubmitting(true);
      setReviewError(null);
      setReviewSuccess(false);

      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: booking.id,
          rating: selectedRating,
          comment: reviewComment.trim() || null,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data?.message || "Failed to submit review.",
        );
      }

      const createdReview = data.review as BookingReview;

      setReview(createdReview);
      setSelectedRating(createdReview.rating);
      setReviewComment(createdReview.comment || "");
      setReviewSuccess(true);
    } catch (error) {
      console.error("Failed to submit review:", error);

      setReviewError(
        error instanceof Error
          ? error.message
          : "Failed to submit review.",
      );
    } finally {
      setReviewSubmitting(false);
    }
  }

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {/* Booking summary */}
          <section className="rounded-2xl border border-[#e4ebe7] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#7a8982]">
                  {booking.service.category || "Service"}
                </p>

                <h1 className="mt-1 text-2xl font-bold text-[#10201b]">
                  {booking.service.name}
                </h1>

                <p className="mt-1 text-sm text-[#71817b]">
                  {booking.package.name}
                </p>
              </div>

              <span className="inline-flex w-fit rounded-full border border-[#d7e4de] bg-[#edf6f2] px-3 py-1.5 text-xs font-semibold text-[#146356]">
                {getStatusLabel(booking.status)}
              </span>
            </div>

            <div className="mt-6 grid gap-4 border-t border-[#edf1ef] pt-5 sm:grid-cols-2">
              <div className="flex gap-3">
                <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-[#146356]" />

                <div>
                  <p className="text-xs text-[#7a8982]">
                    Date
                  </p>

                  <p className="mt-1 text-sm font-semibold text-[#273730]">
                    {formatDate(booking.scheduledDate)}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-[#146356]" />

                <div>
                  <p className="text-xs text-[#7a8982]">
                    Time
                  </p>

                  <p className="mt-1 text-sm font-semibold text-[#273730]">
                    {formatTime(booking.startTime)} -{" "}
                    {formatTime(booking.endTime)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Status timeline */}
          <BookingStatusTimeline status={booking.status} />

          {/* Live worker tracking */}
          {booking.status === "ON_THE_WAY" && (
            <section>
              {hasWorkerLocation ? (
                <CustomerLiveTrackingMap
                  latitude={booking.worker!.latitude as number}
                  longitude={booking.worker!.longitude as number}
                  customerLatitude={
                    hasCustomerLocation
                      ? booking.address.latitude
                      : null
                  }
                  customerLongitude={
                    hasCustomerLocation
                      ? booking.address.longitude
                      : null
                  }
                />
              ) : (
                <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <MapPin className="h-5 w-5" />
                    </div>

                    <div>
                      <h2 className="font-semibold text-gray-900">
                        Tracking your worker
                      </h2>

                      <p className="mt-1 text-sm leading-6 text-gray-500">
                        Your worker is on the way. Live location
                        will appear as soon as their current
                        position is available.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Review section */}
          {canReview && (
            <section className="rounded-2xl border border-[#e4ebe7] bg-white p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
                  <Star className="h-5 w-5 fill-current" />
                </div>

                <div>
                  <h2 className="text-lg font-bold text-[#10201b]">
                    Rate your service
                  </h2>

                  <p className="mt-1 text-sm leading-6 text-[#71817b]">
                    Share your experience with{" "}
                    <span className="font-semibold text-[#273730]">
                      {booking.worker?.user.name}
                    </span>
                    .
                  </p>
                </div>
              </div>

              {reviewLoading ? (
                <div className="mt-6 flex items-center gap-2 rounded-xl bg-[#f5f8f6] px-4 py-4 text-sm text-[#71817b]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#146356]" />
                  Loading your review...
                </div>
              ) : review ? (
                <div className="mt-6 rounded-2xl border border-green-200 bg-green-50/70 p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-green-100 text-green-600">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-green-900">
                        Thank you for your review!
                      </p>

                      <div className="mt-3 flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`h-5 w-5 ${
                              star <= review.rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-gray-300"
                            }`}
                          />
                        ))}
                      </div>

                      {review.comment && (
                        <p className="mt-3 text-sm leading-6 text-green-900">
                          "{review.comment}"
                        </p>
                      )}

                      <p className="mt-2 text-xs text-green-700">
                        Your review helps us improve the
                        service experience.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-6">
                  <p className="text-sm font-semibold text-[#273730]">
                    How would you rate your experience?
                  </p>

                  {/* Star selector */}
                  <div
                    className="mt-3 flex items-center gap-1"
                    onMouseLeave={() => setHoveredRating(0)}
                  >
                    {[1, 2, 3, 4, 5].map((star) => {
                      const activeRating =
                        hoveredRating || selectedRating;

                      return (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} out of 5`}
                          onMouseEnter={() =>
                            setHoveredRating(star)
                          }
                          onFocus={() =>
                            setHoveredRating(star)
                          }
                          onBlur={() =>
                            setHoveredRating(0)
                          }
                          onClick={() => {
                            setSelectedRating(star);
                            setReviewError(null);
                            setReviewSuccess(false);
                          }}
                          className="rounded-lg p-1 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-300"
                        >
                          <Star
                            className={`h-9 w-9 transition-colors ${
                              star <= activeRating
                                ? "fill-amber-400 text-amber-400"
                                : "text-gray-300"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {selectedRating > 0 && (
                    <p className="mt-2 text-xs font-semibold text-[#a07840]">
                      {selectedRating === 1 && "Very poor"}
                      {selectedRating === 2 &&
                        "Needs improvement"}
                      {selectedRating === 3 && "Good"}
                      {selectedRating === 4 && "Very good"}
                      {selectedRating === 5 && "Excellent"}
                    </p>
                  )}

                  {/* Comment */}
                  <div className="mt-5">
                    <label
                      htmlFor="booking-review-comment"
                      className="text-sm font-semibold text-[#273730]"
                    >
                      Tell us about your experience
                      <span className="ml-1 font-normal text-[#9ba7a2]">
                        (optional)
                      </span>
                    </label>

                    <textarea
                      id="booking-review-comment"
                      value={reviewComment}
                      onChange={(event) => {
                        setReviewComment(event.target.value);
                        setReviewError(null);
                        setReviewSuccess(false);
                      }}
                      maxLength={500}
                      rows={4}
                      placeholder="What did you like about the service?"
                      className="mt-2 w-full resize-none rounded-xl border border-[#dfe8e3] bg-[#fbfcfb] px-4 py-3 text-sm text-[#273730] outline-none transition placeholder:text-[#a7b1ad] focus:border-[#146356] focus:bg-white focus:ring-2 focus:ring-[#146356]/10"
                    />

                    <div className="mt-1 flex justify-end">
                      <span className="text-[11px] text-[#9ba7a2]">
                        {reviewComment.length}/500
                      </span>
                    </div>
                  </div>

                  {/* Review error */}
                  {reviewError && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />

                        <p className="text-sm leading-5 text-red-700">
                          {reviewError}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Review success */}
                  {reviewSuccess && (
                    <div className="mt-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />

                        <p className="text-sm leading-5 text-green-700">
                          Review submitted successfully.
                        </p>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSubmitReview}
                    disabled={
                      reviewSubmitting ||
                      selectedRating === 0
                    }
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#146356] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0f5146] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {reviewSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Submitting review...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Submit review
                      </>
                    )}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Cancellation error */}
          {cancelError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />

                <div>
                  <p className="text-sm font-semibold text-red-800">
                    Cancellation failed
                  </p>

                  <p className="mt-1 text-sm leading-6 text-red-700">
                    {cancelError}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Service address */}
          <section className="rounded-2xl border border-[#e4ebe7] bg-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#146356]" />

              <div>
                <h2 className="text-lg font-bold text-[#10201b]">
                  Service address
                </h2>

                <p className="mt-2 text-sm font-semibold text-[#273730]">
                  {booking.address.label}
                </p>

                <p className="mt-1 text-sm leading-6 text-[#71817b]">
                  {booking.address.addressLine}
                  {booking.address.area
                    ? `, ${booking.address.area}`
                    : ""}
                  {`, ${booking.address.city}, ${booking.address.state} - ${booking.address.pincode}`}
                </p>
              </div>
            </div>

            {hasCustomerLocation && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${booking.address.latitude},${booking.address.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#10201b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1a3028]"
              >
                <MapPin className="h-4 w-4" />
                Open in Maps
              </a>
            )}
          </section>

          {/* Price details */}
          <section className="rounded-2xl border border-[#e4ebe7] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-[#10201b]">
              Price details
            </h2>

            <div className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[#71817b]">
                  Base price
                </span>

                <span className="font-medium text-[#273730]">
                  ₹{booking.basePrice.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-[#71817b]">
                  Platform fee
                </span>

                <span className="font-medium text-[#273730]">
                  ₹{booking.platformFee.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-[#71817b]">
                  Discount
                </span>

                <span className="font-medium text-[#273730]">
                  -₹{booking.discount.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-[#edf1ef] pt-4">
                <div className="flex items-center gap-2 font-bold text-[#10201b]">
                  <Receipt className="h-4 w-4 text-[#146356]" />
                  Total
                </div>

                <span className="text-lg font-bold text-[#146356]">
                  ₹{booking.totalAmount.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right sidebar */}
        <aside>
          <section className="rounded-2xl border border-[#e4ebe7] bg-white p-5 sm:p-6 lg:sticky lg:top-6">
            <h2 className="text-lg font-bold text-[#10201b]">
              Your worker
            </h2>

            {booking.worker ? (
              <div className="mt-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e8f2ee] text-[#146356]">
                    <UserRound className="h-6 w-6" />
                  </div>

                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#273730]">
                      {booking.worker.user.name}
                    </p>

                    <p className="mt-0.5 text-sm text-[#71817b]">
                      {booking.worker.skill.join(", ")}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#f5f8f6] p-3">
                    <p className="text-xs text-[#7a8982]">
                      Rating
                    </p>

                    <p className="mt-1 font-semibold text-[#273730]">
                      {booking.worker.rating.toFixed(1)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#f5f8f6] p-3">
                    <p className="text-xs text-[#7a8982]">
                      Experience
                    </p>

                    <p className="mt-1 font-semibold text-[#273730]">
                      {booking.worker.experience} years
                    </p>
                  </div>
                </div>

                {booking.worker.phone && (
                  <a
                    href={`tel:${booking.worker.phone}`}
                    className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-[#146356] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0f5146]"
                  >
                    <Phone className="h-4 w-4" />
                    Call worker
                  </a>
                )}
              </div>
            ) : (
              <div className="mt-5 rounded-xl bg-[#f5f8f6] p-4">
                <p className="text-sm font-semibold text-[#273730]">
                  Finding a suitable worker
                </p>

                <p className="mt-1 text-sm leading-6 text-[#71817b]">
                  We'll assign an eligible worker as soon as
                  one is available.
                </p>
              </div>
            )}

            {/* Reschedule + Cancel booking */}
            {(isReschedulable || (isCancellable && onCancel)) && (
              <div className="mt-6 border-t border-[#edf1ef] pt-5">
                {isReschedulable && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setShowRescheduleModal(true)
                      }
                      disabled={cancelling}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#c8ddd5] bg-[#edf6f2] px-4 py-3 text-sm font-semibold text-[#146356] transition hover:bg-[#e2f0eb] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <CalendarClock className="h-4 w-4" />
                      Reschedule Booking
                    </button>

                    <p className="mt-2 text-center text-xs leading-5 text-[#8a9691]">
                      You can change the date and time until
                      the worker starts traveling.
                    </p>
                  </>
                )}

                {isCancellable && onCancel && (
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(true)}
                    disabled={cancelling}
                    className={`${isReschedulable ? "mt-3 " : ""}flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    Cancel Booking
                  </button>
                )}

                {isCancellable && onCancel && !isReschedulable && (
                  <p className="mt-2 text-center text-xs leading-5 text-[#8a9691]">
                    Cancellation is available until the
                    worker starts traveling to your location.
                  </p>
                )}
              </div>
            )}

            {/* Cancelled state */}
            {booking.status === "CANCELLED" && (
              <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                    <X className="h-4 w-4" />
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-red-800">
                      Booking cancelled
                    </p>

                    <p className="mt-1 text-xs leading-5 text-red-700">
                      This booking is no longer active.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Completed state */}
            {booking.status === "COMPLETED" && (
              <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-600">
                    <Check className="h-4 w-4" />
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-green-800">
                      Booking completed
                    </p>

                    <p className="mt-1 text-xs leading-5 text-green-700">
                      Your service has been completed successfully.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Cancellation confirmation modal */}
      {showCancelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-booking-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>

                <div>
                  <h2
                    id="cancel-booking-title"
                    className="text-lg font-bold text-[#10201b]"
                  >
                    Cancel this booking?
                  </h2>

                  <p className="mt-1 text-sm leading-6 text-[#71817b]">
                    Are you sure you want to cancel this
                    booking? This action cannot be undone.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
                aria-label="Close cancellation dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 rounded-2xl bg-[#f5f8f6] p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#7a8982]">
                Booking
              </p>

              <p className="mt-1 font-semibold text-[#273730]">
                {booking.service.name}
              </p>

              <p className="mt-1 text-sm text-[#71817b]">
                {formatDate(booking.scheduledDate)}
              </p>

              <p className="mt-1 text-sm text-[#71817b]">
                {formatTime(booking.startTime)} -{" "}
                {formatTime(booking.endTime)}
              </p>
            </div>

            {cancelError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {cancelError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                disabled={cancelling}
                className="rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Keep Booking
              </button>

              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {cancelling && (
                  <Loader2
                    size={16}
                    className="animate-spin"
                  />
                )}

                {cancelling
                  ? "Cancelling..."
                  : "Yes, Cancel Booking"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule modal */}
      <RescheduleBookingModal
        open={showRescheduleModal}
        bookingId={booking.id}
        bookingDate={booking.scheduledDate}
        bookingStartTime={booking.startTime}
        onClose={() => setShowRescheduleModal(false)}
        onSuccess={async () => {
          setShowRescheduleModal(false);
          window.location.reload();
        }}
      />
    </>
  );
}
