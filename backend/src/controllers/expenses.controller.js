import prisma from "../prisma.js";

export const listExpenses = async (req, res) => {
  try {
    const expenses = await prisma.expense.findMany({
      orderBy: { date: "desc" },
    });
    return res.json({ success: true, count: expenses.length, expenses });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération dépenses", error: err.message });
  }
};

export const createExpense = async (req, res) => {
  try {
    const {
      category = "Autre",
      beneficiary,
      amount,
      paymentMethod = "Cash",
      description = "",
      date,
      sessionId,
    } = req.body;

    if (!beneficiary || !amount) {
      return res.status(400).json({ success: false, message: "Bénéficiaire et montant sont requis" });
    }

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ success: false, message: "Montant invalide" });
    }

    const id = `EXP-${Date.now()}`;
    const expense = await prisma.expense.create({
      data: {
        id,
        category,
        beneficiary,
        amount: numAmount,
        paymentMethod,
        description: description || null,
        date: date ? new Date(date) : new Date(),
        sessionId: sessionId || null,
        createdBy: req.user?.name || "Utilisateur",
        approvalStatus: req.user?.role === "admin" ? "APPROUVÉ" : "EN_ATTENTE",
        approvedBy: req.user?.role === "admin" ? req.user?.name : null,
      },
    });

    return res.status(201).json({ success: true, message: "Dépense enregistrée", expense });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur création dépense", error: err.message });
  }
};

export const updateExpenseStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["APPROUVÉ", "REJETÉ", "EN_ATTENTE"].includes(status)) {
      return res.status(400).json({ success: false, message: "Statut d'approbation invalide" });
    }

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        approvalStatus: status,
        approvedBy: req.user?.name || "Admin",
      },
    });

    return res.json({ success: true, message: `Dépense ${status.toLowerCase()}`, expense: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur approbation dépense", error: err.message });
  }
};
