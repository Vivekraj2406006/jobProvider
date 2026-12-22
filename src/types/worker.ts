
import { BookingStatus, JobStatus } from "@prisma/client";

export type WorkStatus = JobStatus | BookingStatus;
export type WorkSource = "JOB" | "BOOKING";

export interface WorkerStats {
  assignedJobs: number;
  activeJobs: number;
  completedJobs: number;
  rating: number;
}

export interface ActiveJob {
  id: string;
  source: WorkSource;
  customer: string;
  service: string;
  location: string;
  budget: number;
  status: WorkStatus;
}

export interface RecentJob {
  id: string;
  source: WorkSource;
  service: string;
  amount: number;
  status: WorkStatus;
  date: string;
}

export interface WorkerDashboardData {
  workerName: string;
  stats: WorkerStats;
  activeJob: ActiveJob | null;
  recentJobs: RecentJob[];
}
