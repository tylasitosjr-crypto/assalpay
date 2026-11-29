import prisma from "../prisma.js";

export const getActiveSession = async (req, res) => {
  try {
    const userId = req.user?.id;
    const session = await prisma.cashSession.findFirst({
      where: {
        userId,
        status: "OUVERT",
      },
      orderBy: { openedAt: "desc" },
    });

    return res.json({ success: true, session });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération session", error: err.message });
  }
};

export const listSessions = async (req, res) => {
  try {
    const sessions = await prisma.cashSession.findMany({
      include: { user: true },
      orderBy: { openedAt: "desc" },
      take: 50,
    });
    return res.json({ success: true, count: sessions.length, sessions });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération sessions", error: err.message });
  }
};

export const openSession = async (req, res) => {
  try {
    const { openAmount = 0, depotId = "DEP-01" } = req.body;
    const userId = req.user?.id;
    const userName = req.user?.name || "Caissier";

    // Check if user already has an active session
    const existing = await prisma.cashSession.findFirst({
      where: {
        userId,
        status: "OUVERT",
      },
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Une session est déjà ouverte pour cet utilisateur (${existing.id})`,
        session: existing,
      });
    }

    const sessionId = `SES-${Date.now()}`;
    const session = await prisma.cashSession.create({
      data: {
        id: sessionId,
        userId,
        userName,
        depotId,
        openAmount: Number(openAmount) || 0,
        status: "OUVERT",
        openedAt: new Date(),
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId,
        userName,
        action: "CASH_SESSION_OPENED",
        details: { sessionId, openAmount, depotId },
      },
    });

    return res.status(201).json({ success: true, message: "Session de caisse ouverte", session });
  } catch (err) {
    console.error("Open session error:", err);
    return res.status(500).json({ success: false, message: "Erreur ouverture session", error: err.message });
  }
};

export const closeSession = async (req, res) => {
  try {
    const { id } = req.params;
    const { countedAmounts = {}, note = "" } = req.body;

    const session = await prisma.cashSession.findUnique({
      where: { id },
    });

    if (!session) {
      return res.status(404).json({ success: false, message: "Session non trouvée" });
    }

    if (session.status === "CLÔTURÉ") {
      return res.status(400).json({ success: false, message: "Cette session est déjà clôturée" });
    }

    // Calculate expected totals from invoices and expenses during this session
    const invoices = await prisma.invoice.findMany({
      where: {
        sessionId: id,
        status: { not: "ANNULÉ" },
      },
      include: { payments: true },
    });

    const expenses = await prisma.expense.findMany({
      where: {
        sessionId: id,
        approvalStatus: "APPROUVÉ",
      },
    });

    const creditPayments = await prisma.creditPayment.findMany({
      where: {
        sessionId: id,
      },
    });

    const PAYMENT_METHODS = ["Cash", "Waafi", "CAC", "Saba", "Exim Bank"];
    const expectedAmounts = {};
    let totalExpected = 0;

    PAYMENT_METHODS.forEach((m) => {
      let sum = 0;
      invoices.forEach((inv) => {
        (inv.payments || [])
          .filter((p) => p.method === m)
          .forEach((p) => { sum += p.amount; });
      });
      creditPayments
        .filter((cp) => cp.method === m)
        .forEach((cp) => { sum += cp.amount; });
      expenses
        .filter((e) => e.paymentMethod === m)
        .forEach((e) => { sum -= e.amount; });

      expectedAmounts[m] = sum;
      totalExpected += sum;
    });

    let totalCounted = 0;
    Object.values(countedAmounts).forEach((v) => {
      totalCounted += Number(v) || 0;
    });

    const difference = totalCounted - session.openAmount - totalExpected;

    const updated = await prisma.cashSession.update({
      where: { id },
      data: {
        status: "CLÔTURÉ",
        closedAt: new Date(),
        countedAmounts,
        expectedAmounts,
        difference,
        note: note || null,
      },
    });

    // Audit Log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Caisse",
        action: "CASH_SESSION_CLOSED",
        details: { sessionId: id, totalCounted, totalExpected, difference },
      },
    });

    return res.json({
      success: true,
      message: "Session de caisse clôturée avec succès",
      session: updated,
    });
  } catch (err) {
    console.error("Close session error:", err);
    return res.status(500).json({ success: false, message: "Erreur clôture session", error: err.message });
  }
};
