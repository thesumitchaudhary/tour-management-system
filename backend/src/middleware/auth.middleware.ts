import type { Request, Response, NextFunction } from "express";

import jwt, { type JwtPayload } from "jsonwebtoken";

import { prisma } from "../libs/Prisma.js";

type AppRole = "ADMIN" | "BUSDRIVER" | "TRAVELLER";

type TokenPayload = JwtPayload & {
  userId?: string;
  id?: string;
};

// Add authenticated user information to Express Request.
declare global {
  namespace Express {
    interface Request {
      authUser?: {
        id: string;
        role: AppRole;
      };
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  // 1. Get token from cookie or Authorization header.
  const cookies = (
    req as Request & {
      cookies?: Record<string, string>;
    }
  ).cookies;

  const authHeader = req.headers.authorization;

  const token =
    cookies?.accessToken ||
    cookies?.token ||
    (authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : undefined);

  if (!token) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  // Use the same secret that you use when signing your JWT.
  const secret = process.env.JWTSECRET || process.env.ACCESS_TOKEN_SECRET;

  if (!secret) {
    next(new Error("JWT secret is not configured"));
    return;
  }

  let userId: string;

  // 2. Verify JWT.
  try {
    const decoded = jwt.verify(token, secret) as TokenPayload;

    userId = decoded.userId ?? decoded.id ?? decoded.sub ?? "";

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication token",
      });
      return;
    }
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
    return;
  }

  // 3. Verify user exists in database.
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        role: true,
      },
    });

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User account not found",
      });
      return;
    }

    // 4. Attach authenticated user to request.
    req.authUser = {
      id: user.id,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
}
