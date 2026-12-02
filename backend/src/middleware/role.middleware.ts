import type {
  Request,
  Response,
  NextFunction,
} from "express";

type AppRole = "ADMIN" | "BUSDRIVER" | "TRAVELLER";

export function authorizeRoles(...allowedRoles: AppRole[]) {
  return (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    // Check authentication first.
    if (!req.authUser) {
      res.status(401).json({
        success: false,
        message: "Please login first",
      });
      return;
    }

    // Check user role.
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource",
      });
      return;
    }

    next();
  };
}