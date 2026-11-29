import { Router } from "express";
import {
  listRoles,
  createRole,
  updateRole,
  deleteRole,
  listUsers,
  createUser,
  updateUser,
} from "../controllers/roles.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

// Roles endpoints
router.get("/", listRoles);
router.post("/", authenticate, requireRole("admin"), createRole);
router.put("/:id", authenticate, requireRole("admin"), updateRole);
router.delete("/:id", authenticate, requireRole("admin"), deleteRole);

// Users management endpoints
router.get("/users/all", authenticate, requireRole("admin"), listUsers);
router.post("/users/create", authenticate, requireRole("admin"), createUser);
router.put("/users/:id", authenticate, requireRole("admin"), updateUser);

export default router;
