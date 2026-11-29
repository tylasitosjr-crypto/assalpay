import bcrypt from "bcryptjs";
import prisma from "../prisma.js";

// ── Roles ────────────────────────────────────────────────────────────────────

export const listRoles = async (req, res) => {
  try {
    const roles = await prisma.role.findMany({
      orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
    });
    return res.json({ success: true, count: roles.length, roles });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération rôles", error: err.message });
  }
};

export const createRole = async (req, res) => {
  try {
    const {
      name,
      label,
      badge,
      description = "",
      color = "#3b82f6",
      icon = "🛡️",
      defaultPath = "/",
      allowedRoutes = ["/"],
      permissions = {},
    } = req.body;

    if (!name || !name.trim() || !label || !label.trim()) {
      return res.status(400).json({ success: false, message: "Le nom de code et le libellé du rôle sont requis" });
    }

    // Clean code identifier (e.g. "superviseur_stock")
    const code = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_-]/g, "");

    const existing = await prisma.role.findUnique({ where: { name: code } });
    if (existing) {
      return res.status(400).json({ success: false, message: `Un rôle avec l'identifiant '${code}' existe déjà` });
    }

    // Ensure dashboard "/" is always included in allowedRoutes for basic layout navigation
    const routesSet = new Set(allowedRoutes);
    routesSet.add("/");
    if (defaultPath) routesSet.add(defaultPath);

    const role = await prisma.role.create({
      data: {
        id: `role_${code}`,
        name: code,
        label: label.trim(),
        badge: badge || label.trim(),
        description,
        color,
        icon,
        defaultPath: defaultPath || "/",
        allowedRoutes: Array.from(routesSet),
        permissions: permissions || {},
        isSystem: false,
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Admin",
        action: "ROLE_CREATED",
        details: { roleId: role.id, name: role.name, label: role.label, permissions },
      },
    }).catch(() => null);

    return res.status(201).json({ success: true, message: `Rôle '${role.label}' créé avec succès`, role });
  } catch (err) {
    console.error("Create role error:", err);
    return res.status(500).json({ success: false, message: "Erreur création rôle", error: err.message });
  }
};

export const updateRole = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      label,
      badge,
      description,
      color,
      icon,
      defaultPath,
      allowedRoutes,
      permissions,
    } = req.body;

    const existing = await prisma.role.findFirst({
      where: { OR: [{ id }, { name: id }] },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "Rôle introuvable" });
    }

    // Admin system role cannot be gutted
    if (existing.name === "admin" && permissions && permissions.canManageRoles === false) {
      permissions.canManageRoles = true;
    }

    const updated = await prisma.role.update({
      where: { id: existing.id },
      data: {
        ...(label && { label }),
        ...(badge !== undefined && { badge }),
        ...(description !== undefined && { description }),
        ...(color !== undefined && { color }),
        ...(icon !== undefined && { icon }),
        ...(defaultPath !== undefined && { defaultPath }),
        ...(allowedRoutes && { allowedRoutes }),
        ...(permissions && { permissions }),
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Admin",
        action: "ROLE_UPDATED",
        details: { roleId: updated.id, name: updated.name, permissions },
      },
    }).catch(() => null);

    return res.json({ success: true, message: `Rôle '${updated.label}' mis à jour`, role: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur mise à jour rôle", error: err.message });
  }
};

export const deleteRole = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.role.findFirst({
      where: { OR: [{ id }, { name: id }] },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "Rôle introuvable" });
    }

    if (existing.isSystem) {
      return res.status(400).json({ success: false, message: "Impossible de supprimer un rôle système intégré" });
    }

    // Check if users currently have this role
    const usersCount = await prisma.user.count({ where: { role: existing.name } });
    if (usersCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Impossible de supprimer ce rôle : ${usersCount} utilisateur(s) lui sont actuellement assignés. Réassignez-les d'abord.`,
      });
    }

    await prisma.role.delete({ where: { id: existing.id } });

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Admin",
        action: "ROLE_DELETED",
        details: { roleId: existing.id, name: existing.name },
      },
    }).catch(() => null);

    return res.json({ success: true, message: `Rôle '${existing.label}' supprimé avec succès` });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur suppression rôle", error: err.message });
  }
};

// ── Users ────────────────────────────────────────────────────────────────────

export const listUsers = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        customId: true,
        username: true,
        email: true,
        name: true,
        role: true,
        title: true,
        badge: true,
        avatar: true,
        active: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });
    return res.json({ success: true, count: users.length, users });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération utilisateurs", error: err.message });
  }
};

export const createUser = async (req, res) => {
  try {
    const { username, email, password, name, role, title, badge, avatar } = req.body;

    if (!username || !email || !password || !name || !role) {
      return res.status(400).json({ success: false, message: "Tous les champs principaux sont obligatoires" });
    }

    // Verify role exists
    const roleExists = await prisma.role.findFirst({
      where: { name: role },
    });
    if (!roleExists) {
      return res.status(400).json({ success: false, message: `Le rôle '${role}' n'existe pas dans le système` });
    }

    // Verify unique username / email
    const duplicate = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: username.trim(), mode: "insensitive" } },
          { email: { equals: email.trim(), mode: "insensitive" } },
        ],
      },
    });

    if (duplicate) {
      return res.status(400).json({ success: false, message: "Ce nom d'utilisateur ou cet email est déjà utilisé" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const count = await prisma.user.count();
    const customId = `USR-${String(count + 1).padStart(2, "0")}`;

    const user = await prisma.user.create({
      data: {
        customId,
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password: hashedPassword,
        name: name.trim(),
        role,
        title: title || roleExists.label,
        badge: badge || roleExists.badge || roleExists.label,
        avatar: avatar || roleExists.icon || "👤",
        active: true,
      },
      select: {
        id: true,
        customId: true,
        username: true,
        email: true,
        name: true,
        role: true,
        title: true,
        badge: true,
        avatar: true,
        active: true,
        createdAt: true,
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Admin",
        action: "USER_CREATED",
        details: { userId: user.id, username: user.username, role: user.role, name: user.name },
      },
    }).catch(() => null);

    return res.status(201).json({ success: true, message: `Utilisateur ${user.name} créé avec le rôle ${roleExists.label}`, user });
  } catch (err) {
    console.error("Create user error:", err);
    return res.status(500).json({ success: false, message: "Erreur création utilisateur", error: err.message });
  }
};

export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, role, title, badge, active, password } = req.body;

    const dataToUpdate = {};
    if (name) dataToUpdate.name = name.trim();
    if (title) dataToUpdate.title = title.trim();
    if (badge) dataToUpdate.badge = badge.trim();
    if (active !== undefined) dataToUpdate.active = Boolean(active);
    if (password && password.trim()) {
      dataToUpdate.password = await bcrypt.hash(password.trim(), 10);
    }
    if (role) {
      const roleExists = await prisma.role.findFirst({ where: { name: role } });
      if (!roleExists) {
        return res.status(400).json({ success: false, message: `Rôle '${role}' introuvable` });
      }
      dataToUpdate.role = role;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: dataToUpdate,
      select: {
        id: true,
        customId: true,
        username: true,
        email: true,
        name: true,
        role: true,
        title: true,
        badge: true,
        avatar: true,
        active: true,
      },
    });

    return res.json({ success: true, message: "Utilisateur mis à jour", user: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur modification utilisateur", error: err.message });
  }
};
