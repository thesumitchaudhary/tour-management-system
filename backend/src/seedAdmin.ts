import "dotenv/config";
import bcrypt from "bcrypt";
import { prisma } from "./libs/Prisma.js";

const adminRegister = async () => {
  const ADMIN_FIRSTNAME = process.env.ADMIN_FIRSTNAME?.trim();
  const ADMIN_LASTNAME = process.env.ADMIN_LASTNAME?.trim();
  const ADMIN_EMAIL = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const { ADMIN_PASSWORD } = process.env;

  if (!ADMIN_FIRSTNAME || !ADMIN_LASTNAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error(
      "Missing required env vars: ADMIN_FIRSTNAME, ADMIN_LASTNAME, ADMIN_EMAIL, ADMIN_PASSWORD",
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: ADMIN_EMAIL },
  });

  if (existingUser) {
    if (existingUser.role !== "ADMIN") {
      throw new Error("ADMIN_EMAIL already belongs to a non-admin user.");
    }
    const passwordMatches = await bcrypt.compare(ADMIN_PASSWORD, existingUser.password);
    if (
      existingUser.firstName === ADMIN_FIRSTNAME &&
      existingUser.lastName === ADMIN_LASTNAME &&
      passwordMatches &&
      existingUser.verified_At
    ) {
      console.log("Admin is already in sync.");
      return;
    }

    await prisma.user.update({
      where: { id: existingUser.id, role: "ADMIN" },
      data: {
        firstName: ADMIN_FIRSTNAME,
        lastName: ADMIN_LASTNAME,
        ...(passwordMatches ? {} : { password: await bcrypt.hash(ADMIN_PASSWORD, 10) }),
        verified_At: existingUser.verified_At ?? new Date(),
      },
    });
    console.log("Admin synced successfully.");
    return;
  }

  const password = await bcrypt.hash(ADMIN_PASSWORD, 10);

  await prisma.user.create({
    data: {
      firstName: ADMIN_FIRSTNAME,
      lastName: ADMIN_LASTNAME,
      email: ADMIN_EMAIL,
      password,
      role: "ADMIN",
      verified_At: new Date(),
    },
  });

  console.log("Admin created successfully.");
};

adminRegister()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch((error: unknown) => {
    console.error("Admin seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
