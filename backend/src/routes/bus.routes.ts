import { Router } from "express";
import type { Request, Response } from "express";

import { createBusController } from "../controller/bus.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

import { authorizeRoles } from "../middleware/role.middleware.js";

import { getAllBusesController } from "../controller/bus.controller.js";

import { getBusByIdController } from "../controller/bus.controller.js";

import { updateBusController } from "../controller/bus.controller.js";

const router = Router();

router.post("/", authenticate, authorizeRoles("ADMIN"), createBusController);

router.get("/", authenticate, authorizeRoles("ADMIN"), getAllBusesController);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  getAllBusesController,
);

router.patch(
  "/:id",
  authenticate,
  authorizeRoles("ADMIN"),
  updateBusController,
);
export default router;
