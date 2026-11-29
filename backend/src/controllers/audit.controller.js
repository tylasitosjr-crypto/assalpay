import prisma from "../prisma.js";

export const listAuditLogs = async (req, res) => {
  try {
    const { limit = 100 } = req.query;
    const logs = await prisma.auditLog.findMany({
      orderBy: { timestamp: "desc" },
      take: Number(limit) || 100,
    });
    return res.json({ success: true, count: logs.length, logs });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération audit", error: err.message });
  }
};

export const createAuditLog = async (req, res) => {
  try {
    const { action, details } = req.body;
    const log = await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id || null,
        userName: req.user?.name || "Système",
        action: action || "CUSTOM_ACTION",
        details: details || {},
      },
    });
    return res.status(201).json({ success: true, log });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur enregistrement audit", error: err.message });
  }
};
