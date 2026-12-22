
import "dotenv/config";

import { PrismaClient, Role } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

import { hashPassword } from "@/lib/auth";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not configured.");
}

const pool = new Pool({
  connectionString: databaseUrl,
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
});

const DEMO_PASSWORD = "SmartWorker@123";
const PACKAGE_NAME = "Standard";

// Seed demo accounts in development by default.
// Set SEED_DEMO_USERS=false to skip demo account creation.
const SEED_DEMO_USERS =
  process.env.NODE_ENV !== "production" &&
  process.env.SEED_DEMO_USERS !== "false";

const services = [
  {
    name: "AC Service",
    description:
      "Routine AC servicing including cleaning of filters and performance inspection.",
    price: 599,
    category: "Appliance Repair",
    imageUrl: "/services/ac-service.jpg",
    durationMin: 60,
  },
  {
    name: "AC Repair",
    description:
      "Diagnosis and repair of cooling, gas leakage, and electrical issues.",
    price: 899,
    category: "Appliance Repair",
    imageUrl: "/services/ac-repair.jpg",
    durationMin: 90,
  },
  {
    name: "Refrigerator Repair",
    description:
      "Repair of cooling issues, compressors, thermostats, and wiring.",
    price: 699,
    category: "Appliance Repair",
    imageUrl: "/services/refrigerator.jpg",
    durationMin: 90,
  },
  {
    name: "Washing Machine Repair",
    description:
      "Repair for semi-automatic and fully automatic washing machines.",
    price: 649,
    category: "Appliance Repair",
    imageUrl: "/services/washing-machine.jpg",
    durationMin: 90,
  },
  {
    name: "TV Repair",
    description: "LED, LCD, and Smart TV repair and diagnostics.",
    price: 599,
    category: "Appliance Repair",
    imageUrl: "/services/tv-repair.jpg",
    durationMin: 90,
  },
  {
    name: "Plumber Visit",
    description: "Professional plumbing inspection and minor repairs.",
    price: 299,
    category: "Home Services",
    imageUrl: "/services/plumber.jpg",
    durationMin: 45,
  },
  {
    name: "Tap Repair",
    description: "Repair and replacement of leaking taps and fittings.",
    price: 399,
    category: "Home Services",
    imageUrl: "/services/tap-repair.jpg",
    durationMin: 60,
  },
  {
    name: "Electrician Visit",
    description: "Electrical inspection and troubleshooting.",
    price: 299,
    category: "Home Services",
    imageUrl: "/services/electrician.jpg",
    durationMin: 45,
  },
  {
    name: "Fan Installation",
    description: "Ceiling fan installation and wiring setup.",
    price: 449,
    category: "Home Services",
    imageUrl: "/services/fan-installation.jpg",
    durationMin: 60,
  },
  {
    name: "Carpenter Visit",
    description: "Furniture repair and installation services.",
    price: 349,
    category: "Home Services",
    imageUrl: "/services/carpenter.jpg",
    durationMin: 60,
  },
  {
    name: "Furniture Repair",
    description: "Repair of tables, chairs, wardrobes, and cabinets.",
    price: 699,
    category: "Home Services",
    imageUrl: "/services/furniture-repair.jpg",
    durationMin: 90,
  },
  {
    name: "Bathroom Cleaning",
    description: "Deep cleaning and sanitization of bathrooms.",
    price: 499,
    category: "Cleaning",
    imageUrl: "/services/bathroom-cleaning.jpg",
    durationMin: 90,
  },
  {
    name: "Kitchen Cleaning",
    description:
      "Deep kitchen cleaning including chimney exterior and counters.",
    price: 799,
    category: "Cleaning",
    imageUrl: "/services/kitchen-cleaning.jpg",
    durationMin: 120,
  },
  {
    name: "Sofa Cleaning",
    description: "Professional vacuuming and stain treatment for sofas.",
    price: 699,
    category: "Cleaning",
    imageUrl: "/services/sofa-cleaning.jpg",
    durationMin: 90,
  },
  {
    name: "Full Home Cleaning",
    description: "Complete cleaning package for apartments and houses.",
    price: 2999,
    category: "Cleaning",
    imageUrl: "/services/home-cleaning.jpg",
    durationMin: 240,
  },
  {
    name: "Haircut At Home",
    description: "Professional haircut service at your doorstep.",
    price: 299,
    category: "Beauty & Wellness",
    imageUrl: "/services/haircut.jpg",
    durationMin: 45,
  },
  {
    name: "Facial",
    description:
      "Skin care and facial treatment by trained professionals.",
    price: 799,
    category: "Beauty & Wellness",
    imageUrl: "/services/facial.jpg",
    durationMin: 60,
  },
  {
    name: "Massage Therapy",
    description: "Relaxing full-body massage at home.",
    price: 1299,
    category: "Beauty & Wellness",
    imageUrl: "/services/massage.jpg",
    durationMin: 60,
  },
  {
    name: "Laptop Repair",
    description:
      "Hardware and software troubleshooting for laptops.",
    price: 799,
    category: "Technology",
    imageUrl: "/services/laptop-repair.jpg",
    durationMin: 90,
  },
  {
    name: "Mobile Repair",
    description:
      "Screen, battery, charging, and software issue repair.",
    price: 599,
    category: "Technology",
    imageUrl: "/services/mobile-repair.jpg",
    durationMin: 60,
  },
  {
    name: "WiFi Setup",
    description: "Router installation and home network setup.",
    price: 499,
    category: "Technology",
    imageUrl: "/services/wifi-setup.jpg",
    durationMin: 60,
  },
];

const demoWorkers = [
  {
    name: "Ankit Kumar",
    email: "ankit@smartworker.demo",
    experience: 5,
    rating: 4.8,
    completedJobs: 38,
    phone: "9000000001",
    area: "Boring Road",
    pincode: "800001",
    latitude: 25.6022,
    longitude: 85.1371,
    skill: [
      "AC Service",
      "AC Repair",
      "Refrigerator Repair",
      "Washing Machine Repair",
      "TV Repair",
    ],
  },
  {
    name: "Rahul Kumar",
    email: "rahul@smartworker.demo",
    experience: 4,
    rating: 4.7,
    completedJobs: 29,
    phone: "9000000002",
    area: "Kankarbagh",
    pincode: "800020",
    latitude: 25.588,
    longitude: 85.15,
    skill: [
      "Plumber Visit",
      "Tap Repair",
      "Electrician Visit",
      "Fan Installation",
      "Carpenter Visit",
      "Furniture Repair",
    ],
  },
  {
    name: "Amit Kumar",
    email: "amit@smartworker.demo",
    experience: 3,
    rating: 4.6,
    completedJobs: 22,
    phone: "9000000003",
    area: "Rajendra Nagar",
    pincode: "800016",
    latitude: 25.6061,
    longitude: 85.118,
    skill: [
      "Bathroom Cleaning",
      "Kitchen Cleaning",
      "Sofa Cleaning",
      "Full Home Cleaning",
    ],
  },
  {
    name: "Neha Sharma",
    email: "neha@smartworker.demo",
    experience: 4,
    rating: 4.9,
    completedJobs: 31,
    phone: "9000000004",
    area: "Patliputra",
    pincode: "800013",
    latitude: 25.5945,
    longitude: 85.128,
    skill: [
      "Haircut At Home",
      "Facial",
      "Massage Therapy",
    ],
  },
  {
    name: "Sanjay Kumar",
    email: "sanjay@smartworker.demo",
    experience: 5,
    rating: 4.8,
    completedJobs: 35,
    phone: "9000000005",
    area: "Rajiv Nagar",
    pincode: "800025",
    latitude: 25.612,
    longitude: 85.145,
    skill: [
      "Laptop Repair",
      "Mobile Repair",
      "WiFi Setup",
    ],
  },
];

async function seedServicesAndPackages() {
  console.log("\nSeeding services and packages...");

  for (const serviceSeed of services) {
    const {
      durationMin,
      ...serviceData
    } = serviceSeed;

    // Service.name is unique, so upsert is safe and repeatable.
    const service = await prisma.service.upsert({
      where: {
        name: serviceData.name,
      },
      create: {
        ...serviceData,
        isActive: true,
      },
      update: {
        ...serviceData,
        isActive: true,
      },
    });

    const packageData = {
      name: PACKAGE_NAME,
      description: `${service.name} standard service package.`,
      price: service.price,
      durationMin,
      isActive: true,
    };

    // ServicePackage has no unique [serviceId, name] constraint.
    // Find the existing package instead of creating duplicates.
    const existingPackage =
      await prisma.servicePackage.findFirst({
        where: {
          serviceId: service.id,
          name: PACKAGE_NAME,
        },
        select: {
          id: true,
        },
      });

    if (existingPackage) {
      await prisma.servicePackage.update({
        where: {
          id: existingPackage.id,
        },
        data: packageData,
      });
    } else {
      await prisma.servicePackage.create({
        data: {
          serviceId: service.id,
          ...packageData,
        },
      });
    }

    console.log(`  ✓ ${service.name}`);
  }

  console.log(`Seeded/updated ${services.length} services and packages.`);
}

async function seedDemoCustomer() {
  console.log("\nSeeding demo customer...");

  const email = "customer@smartworker.demo";
  const password = await hashPassword(DEMO_PASSWORD);

  const customer = await prisma.user.upsert({
    where: {
      email,
    },
    create: {
      name: "Demo Customer",
      email,
      password,
      role: Role.CUSTOMER,
    },
    update: {
      name: "Demo Customer",
      password,
      role: Role.CUSTOMER,
    },
  });

  const addressData = {
    label: "Demo Home",
    name: "Demo Customer",
    phone: "9000000010",
    addressLine: "Boring Road, Patna",
    area: "Boring Road",
    city: "Patna",
    state: "Bihar",
    pincode: "800001",
    latitude: 25.5941,
    longitude: 85.1376,
    isDefault: true,
  };

  const existingAddress = await prisma.address.findFirst({
    where: {
      userId: customer.id,
      label: addressData.label,
    },
    select: {
      id: true,
    },
  });

  const address = existingAddress
    ? await prisma.address.update({
        where: {
          id: existingAddress.id,
        },
        data: addressData,
      })
    : await prisma.address.create({
        data: {
          userId: customer.id,
          ...addressData,
        },
      });

  console.log(`  ✓ ${email}`);
  console.log("  ✓ Demo customer address");

  return {
    customer,
    address,
  };
}

async function seedDemoWorkers() {
  console.log("\nSeeding demo workers...");

  for (const workerSeed of demoWorkers) {
    const {
      skill,
      email,
      name,
      ...workerData
    } = workerSeed;

    const password = await hashPassword(DEMO_PASSWORD);

    const user = await prisma.user.upsert({
      where: {
        email,
      },
      create: {
        name,
        email,
        password,
        role: Role.WORKER,
      },
      update: {
        name,
        password,
        role: Role.WORKER,
      },
    });

    const worker = await prisma.worker.upsert({
      where: {
        userId: user.id,
      },
      create: {
        userId: user.id,
        ...workerData,
        skill,
        city: "Patna",
        state: "Bihar",
        bio: `Experienced professional providing ${skill.join(", ")} services.`,
        isAvailable: true,
      },
      update: {
        ...workerData,
        skill,
        city: "Patna",
        state: "Bihar",
        bio: `Experienced professional providing ${skill.join(", ")} services.`,
        isAvailable: true,
      },
    });

    // Day of week: 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
    // The matching service interprets these using Asia/Kolkata.
    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek++) {
      await prisma.workerAvailability.upsert({
        where: {
          workerId_dayOfWeek: {
            workerId: worker.id,
            dayOfWeek,
          },
        },
        create: {
          workerId: worker.id,
          dayOfWeek,
          startTime: "08:00",
          endTime: "22:00",
          isActive: true,
        },
        update: {
          startTime: "08:00",
          endTime: "22:00",
          isActive: true,
        },
      });
    }

    console.log(`  ✓ ${email} — ${skill.length} skills`);
  }

  console.log(`Seeded/updated ${demoWorkers.length} demo workers.`);
}

async function main() {
  console.log("==================================");
  console.log("       SMARTWORKER DATABASE SEED");
  console.log("==================================");

  await seedServicesAndPackages();

  if (SEED_DEMO_USERS) {
    await seedDemoCustomer();
    await seedDemoWorkers();
  } else {
    console.log("\nSkipping demo customer and worker accounts.");
  }

  console.log("\n✅ SmartWorker seed completed successfully.");
}

main()
  .catch((error: unknown) => {
    console.error("\n❌ SmartWorker seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
