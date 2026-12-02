import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const JWT_SECRET = process.env.JWTSECRET;

if (!JWT_SECRET) {
  throw new Error("JWTSECRET is missing in .env");
}

declare global {
  namespace Express {
    interface Request {
      user?: jwt.JwtPayload;
    }
  }
}

const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  try {
    const cookieToken: unknown = req.cookies?.token;
    const authHeader = req.get("authorization") ?? "";
    const bearerToken = /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1];

    const token =
      typeof cookieToken === "string" && cookieToken.trim()
        ? cookieToken.trim()
        : bearerToken;

    if (!token) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded === "string" || typeof decoded.id !== "string") {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }
    req.user = decoded;
  } catch {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }

  next();
};

export default authMiddleware;
