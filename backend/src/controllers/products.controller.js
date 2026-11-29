import prisma from "../prisma.js";

export const listProducts = async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { active: true },
      include: {
        stockLevels: true,
      },
      orderBy: { name: "asc" },
    });

    // Format products so they match frontend expectations
    const formatted = products.map((p) => {
      // Build stockByDepot object from relations if present, or fallback to JSON
      const stockByDepot = {};
      if (p.stockLevels && p.stockLevels.length > 0) {
        for (const sl of p.stockLevels) {
          stockByDepot[sl.depotId] = {
            physical: sl.physical,
            reserved: sl.reserved,
            transit: sl.transit,
          };
        }
      } else if (p.stockByDepot && typeof p.stockByDepot === "object") {
        Object.assign(stockByDepot, p.stockByDepot);
      }

      return {
        ...p,
        stockByDepot,
      };
    });

    return res.json({ success: true, count: formatted.length, products: formatted });
  } catch (err) {
    console.error("Error listing products:", err);
    return res.status(500).json({ success: false, message: "Erreur récupération produits", error: err.message });
  }
};

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await prisma.product.findFirst({
      where: {
        OR: [{ id }, { customId: id }, { ref: id }],
      },
      include: { stockLevels: true },
    });

    if (!product) {
      return res.status(404).json({ success: false, message: "Produit non trouvé" });
    }

    return res.json({ success: true, product });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération produit", error: err.message });
  }
};

export const createProduct = async (req, res) => {
  try {
    const {
      ref,
      barcode,
      name,
      category,
      unitBase = "pièce",
      purchasePrice = 0,
      stockAlertThreshold = 10,
      saleUnits = [],
      stockByDepot = { "DEP-01": { physical: 0, reserved: 0 }, "DEP-02": { physical: 0, reserved: 0 }, "DEP-03": { physical: 0, reserved: 0 } },
    } = req.body;

    if (!name || !ref) {
      return res.status(400).json({ success: false, message: "Le nom et la référence (REF) sont obligatoires" });
    }

    // Check unique ref
    const existing = await prisma.product.findUnique({ where: { ref } });
    if (existing) {
      return res.status(400).json({ success: false, message: `La référence ${ref} existe déjà` });
    }

    const customId = `prod-${Date.now()}`;
    const product = await prisma.product.create({
      data: {
        id: customId,
        customId,
        ref,
        barcode: barcode || null,
        name,
        category: category || "Alimentaire",
        unitBase,
        purchasePrice: Number(purchasePrice) || 0,
        stockAlertThreshold: Number(stockAlertThreshold) || 10,
        saleUnits: saleUnits || [],
        stockByDepot,
      },
    });

    // Create stock levels for all 3 depots
    for (const [depotId, st] of Object.entries(stockByDepot)) {
      await prisma.stockLevel.create({
        data: {
          productId: product.id,
          depotId,
          physical: Number(st.physical) || 0,
          reserved: Number(st.reserved) || 0,
          transit: Number(st.transit) || 0,
        },
      }).catch(() => null);
    }

    // Audit log
    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Système",
        action: "CREATE_PRODUCT",
        details: { productId: product.id, ref: product.ref, name: product.name },
      },
    }).catch(() => null);

    return res.status(201).json({ success: true, message: "Produit créé avec succès", product });
  } catch (err) {
    console.error("Create product error:", err);
    return res.status(500).json({ success: false, message: "Erreur création produit", error: err.message });
  }
};

export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      category,
      barcode,
      purchasePrice,
      stockAlertThreshold,
      saleUnits,
      active,
    } = req.body;

    const dataToUpdate = {};
    if (name !== undefined) dataToUpdate.name = name;
    if (category !== undefined) dataToUpdate.category = category;
    if (barcode !== undefined) dataToUpdate.barcode = barcode;
    if (purchasePrice !== undefined) dataToUpdate.purchasePrice = Number(purchasePrice);
    if (stockAlertThreshold !== undefined) dataToUpdate.stockAlertThreshold = Number(stockAlertThreshold);
    if (saleUnits !== undefined) dataToUpdate.saleUnits = saleUnits;
    if (active !== undefined) dataToUpdate.active = Boolean(active);

    const updated = await prisma.product.update({
      where: { id },
      data: dataToUpdate,
    });

    return res.json({ success: true, message: "Produit mis à jour", product: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur mise à jour produit", error: err.message });
  }
};

export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.product.update({
      where: { id },
      data: { active: false },
    });
    return res.json({ success: true, message: "Produit archivé avec succès" });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur suppression produit", error: err.message });
  }
};
