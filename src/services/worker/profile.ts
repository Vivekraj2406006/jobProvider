import { prisma } from "@/lib/prisma";

export interface UpdateWorkerProfileInput {
  user?: {
    name?: string;
    email?: string;
  };
  worker?: {
    bio?: string | null;
    phone?: string | null;
    experience?: number;
    skill?: string[];
    area?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
}

function formatWorkerProfile(worker: {
  id: string;
  bio: string | null;
  experience: number;
  rating: number;
  completedJobs: number;
  isAvailable: boolean;
  phone: string | null;
  profileImage: string | null;
  skill: string[];
  state: string | null;
  city: string | null;
  area: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  user: {
    id: string;
    name: string;
    email: string;
  };
}) {
  return {
    id: worker.id,

    name: worker.user.name,
    email: worker.user.email,

    bio: worker.bio,
    experience: worker.experience,

    rating: worker.rating,
    completedJobs: worker.completedJobs,

    isAvailable: worker.isAvailable,

    phone: worker.phone,
    profileImage: worker.profileImage,

    skill: worker.skill,

    state: worker.state,
    city: worker.city,
    area: worker.area,
    pincode: worker.pincode,

    latitude: worker.latitude,
    longitude: worker.longitude,
  };
}

export async function getWorkerProfile(userId: string) {
  const worker = await prisma.worker.findUnique({
    where: {
      userId,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  if (!worker) {
    throw new Error("Worker profile not found.");
  }

  return formatWorkerProfile(worker);
}

export async function updateWorkerProfile(
  userId: string,
  input: UpdateWorkerProfileInput,
) {
  const updatedWorker = await prisma.$transaction(async (tx) => {
    const existingWorker = await tx.worker.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
      },
    });

    if (!existingWorker) {
      throw new Error("Worker profile not found.");
    }

    if (input.user && Object.keys(input.user).length > 0) {
      await tx.user.update({
        where: {
          id: userId,
        },
        data: input.user,
      });
    }

    if (input.worker && Object.keys(input.worker).length > 0) {
      return tx.worker.update({
        where: {
          userId,
        },
        data: input.worker,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });
    }

    return tx.worker.findUniqueOrThrow({
      where: {
        userId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  });

  return formatWorkerProfile(updatedWorker);
}
