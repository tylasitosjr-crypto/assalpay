import prisma from "../prisma.js";

export const listSuppliers = async (req, res) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      include: {
        receipts: {
          select: { id: true, totalCost: true, status: true, createdAt: true },
        },
      },
      orderBy: { name: "asc" },
    });
    return res.json({ success: true, count: suppliers.length, suppliers });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération fournisseurs", error: err.message });
  }
};

export const createSupplier = async (req, res) => {
  try {
    const { name, contact, phone, email, address, nif } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Le nom du fournisseur est obligatoire" });
    }

    const count = await prisma.supplier.count();
    const id = `FOU-${String(count + 1).padStart(3, "0")}`;

    const supplier = await prisma.supplier.create({
      data: {
        id,
        name: name.trim(),
        contact: contact || null,
        phone: phone || null,
        email: email || null,
        address: address || null,
        nif: nif || null,
      },
    });

    return res.status(201).json({ success: true, message: "Fournisseur créé", supplier });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur création fournisseur", error: err.message });
  }
};
