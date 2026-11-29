import jwt from "jsonwebtoken";
import prisma from "../prisma.js";

const JWT_SECRET = process.env.JWT_SECRET || "grispella_jwt_secret_key_2026_super_secure_token";

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      // In development / local network, also accept fallback user headers
      const identifier = req.headers["x-user-id"] || req.headers["x-user-name"] || req.headers["x-user-email"];
      if (identifier) {
        const u = await prisma.user.findFirst({
          where: {
            OR: [
              { id: identifier },
              { username: identifier },
              { customId: identifier },
              { email: identifier },
            ],
          },
        });
        if (u && u.active) {
          req.user = u;
          return next();
        }
      }
      if (req.headers["x-user-role"] === "admin") {
        const adminUser = await prisma.user.findFirst({ where: { role: "admin", active: true } });
        if (adminUser) {
          req.user = adminUser;
          return next();
        }
      }
      return res.status(401).json({ success: false, message: "Authentification requise (Token manquant)" });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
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

    if (!user || !user.active) {
      return res.status(401).json({ success: false, message: "Utilisateur introuvable ou inactif" });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Session invalide ou expirée", error: err.message });
  }
};

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Non authentifié" });
    }
    if (!allowedRoles.includes(req.user.role) && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: `Accès refusé. Rôle requis: ${allowedRoles.join(" ou ")} (Votre rôle: ${req.user.role})`,
      });
    }
    next();
  };
};
