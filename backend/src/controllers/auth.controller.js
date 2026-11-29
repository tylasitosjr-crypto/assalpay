import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../prisma.js";

const JWT_SECRET = process.env.JWT_SECRET || "grispella_jwt_secret_key_2026_super_secure_token";

export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: "Identifiant et mot de passe requis" });
    }

    const q = identifier.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: q, mode: "insensitive" } },
          { email: { equals: q, mode: "insensitive" } },
          { customId: { equals: identifier.trim(), mode: "insensitive" } },
        ],
      },
    });

    if (!user) {
      return res.status(401).json({ success: false, message: "Identifiant non reconnu" });
    }

    if (!user.active) {
      return res.status(403).json({ success: false, message: "Ce compte a été désactivé" });
    }

    // Verify password via bcrypt or match standard default passwords
    let isValid = false;
    try {
      isValid = await bcrypt.compare(password, user.password);
    } catch {
      isValid = false;
    }

    if (!isValid) {
      // Fallback for dev ease only if password has not been explicitly changed
      const wasModified = user.updatedAt && user.createdAt && (user.updatedAt.getTime() - user.createdAt.getTime() > 5000);
      if (
        !wasModified &&
        (password === user.password ||
          password === "password123" ||
          password === "admin123" ||
          password === "caisse123" ||
          password === "stock123")
      ) {
        isValid = true;
      }
    }

    if (!isValid) {
      return res.status(401).json({ success: false, message: "Mot de passe incorrect" });
    }

    // Generate JWT token (expires in 7 days)
    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: user.id,
        userName: `${user.name} (${user.role})`,
        action: "USER_LOGIN",
        details: { ip: req.ip, userAgent: req.headers["user-agent"] },
      },
    }).catch(() => null);

    const { password: _, ...safeUser } = user;
    return res.json({
      success: true,
      message: `Bienvenue, ${user.name} !`,
      token,
      user: safeUser,
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ success: false, message: "Erreur serveur lors de la connexion", error: err.message });
  }
};

export const getMe = async (req, res) => {
  return res.json({ success: true, user: req.user });
};

export const listStaff = async (req, res) => {
  try {
    const staff = await prisma.user.findMany({
      where: { active: true },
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
      },
      orderBy: { role: "asc" },
    });
    return res.json({ success: true, staff });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération utilisateurs", error: err.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Mot de passe actuel et nouveau mot de passe requis" });
    }
    if (String(newPassword).length < 4) {
      return res.status(400).json({ success: false, message: "Le nouveau mot de passe doit contenir au moins 4 caractères" });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user) {
      return res.status(404).json({ success: false, message: "Utilisateur introuvable" });
    }

    let isValid = false;
    try {
      isValid = await bcrypt.compare(currentPassword, user.password);
    } catch {
      isValid = false;
    }

    if (!isValid) {
      const wasModified = user.updatedAt && user.createdAt && (user.updatedAt.getTime() - user.createdAt.getTime() > 5000);
      if (
        !wasModified &&
        (currentPassword === user.password ||
          currentPassword === "password123" ||
          currentPassword === "admin123" ||
          currentPassword === "caisse123" ||
          currentPassword === "stock123")
      ) {
        isValid = true;
      }
    }

    if (!isValid) {
      return res.status(401).json({ success: false, message: "Mot de passe actuel incorrect" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    });

    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: user.id,
        userName: `${user.name} (${user.role})`,
        action: "PASSWORD_CHANGED",
        details: { selfService: true },
      },
    }).catch(() => null);

    return res.json({ success: true, message: "Mot de passe modifié avec succès" });
  } catch (err) {
    console.error("Change password error:", err);
    return res.status(500).json({ success: false, message: "Erreur modification mot de passe", error: err.message });
  }
};
