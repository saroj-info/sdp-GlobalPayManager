/** Rate, tier discount, billing and remuneration lines of a contract. */
import type { Response } from "express";
import { withoutClientRate } from "../../../lib/access";
import { pick, RATE_LINE_FIELDS } from "../../../lib/fields";
import { storage } from "../../../storage";
import { hidesSdpCharge, rateLineBody } from "./rateLineBody";

export async function listRateLines(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    const lines = await storage.getContractRateLines(id);
    // Only SDP and the employer see the billed rate, and on internal work (what SDP charges) only SDP.
    const viewer = req.contractViewer;
    const showClientRate = viewer === 'sdp' || (viewer === 'employer' && !!(contract as any).isForClient);
    res.json(showClientRate ? lines : lines.map(withoutClientRate));
  } catch (error: any) {
    console.error("Error fetching contract rate lines:", error);
    res.status(500).json({ message: "Failed to fetch rate lines" });
  }
}

export async function listTierDiscounts(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    // Ownership check (same rule as PUT /api/contracts/:id): non-SDP users
    // may only read tiers on their own business's contracts.
    if (req.user?.userType !== 'sdp_internal') {
      const business = await storage.getPrimaryBusinessForUser(req.user?.id);
      if (!business || contract.businessId !== business.id) {
        return res.status(403).json({ message: "Unauthorized" });
      }
    }
    const rows = await storage.getContractTierDiscounts(id);
    res.json(rows);
  } catch (error: any) {
    console.error("Error fetching contract tier discounts:", error?.message ?? String(error));
    res.status(500).json({ message: "Failed to fetch tier discounts" });
  }
}

export async function createRateLine(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    const line = await storage.createContractRateLine({ ...rateLineBody(req, contract), contractId: id } as any);
    res.status(201).json(line);
  } catch (error: any) {
    console.error("Error creating contract rate line:", error);
    res.status(500).json({ message: "Failed to create rate line" });
  }
}

export async function replaceRateLines(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    const emptyToNull = (v: any) => (v === '' || v === undefined ? null : v);
    const lines = (req.body.lines || [])
      .filter((l: any) => l && l.projectName && l.rate !== '' && l.rate != null)
      .map((l: any, i: number) => ({
        ...pick(l, RATE_LINE_FIELDS),
        contractId: id,
        sortOrder: i,
        rate: String(l.rate),
        clientRate: emptyToNull(l.clientRate),
        projectCode: emptyToNull(l.projectCode),
        startDate: l.startDate ? new Date(l.startDate) : null,
        endDate: l.endDate ? new Date(l.endDate) : null,
        notes: emptyToNull(l.notes),
      }));
    // On internal work the client rate is SDP's charge, which the business never
    // sees: keep the stored value when the business saves its rates.
    if (hidesSdpCharge(req, contract)) {
      const before = await storage.getContractRateLines(id);
      for (const line of lines) {
        const old = before.find((b) => b.projectName === line.projectName && (b.projectCode ?? null) === line.projectCode);
        line.clientRate = old?.clientRate ?? null;
      }
    }
    const saved = await storage.replaceContractRateLines(id, lines);
    res.json(hidesSdpCharge(req, contract) ? saved.map(withoutClientRate) : saved);
  } catch (error: any) {
    console.error("Error replacing contract rate lines:", error);
    res.status(500).json({ message: "Failed to replace rate lines" });
  }
}

export async function updateRateLine(req: any, res: Response) {
  try {
    const { id, lineId } = req.params;
    const lines = await storage.getContractRateLines(id);
    if (!lines.some((l) => l.id === lineId)) return res.status(404).json({ message: "Rate line not found on this contract" });
    const line = await storage.updateContractRateLine(lineId, rateLineBody(req, req.contract) as any);
    res.json(hidesSdpCharge(req, req.contract) ? withoutClientRate(line) : line);
  } catch (error: any) {
    res.status(500).json({ message: "Failed to update rate line" });
  }
}

export async function deleteRateLine(req: any, res: Response) {
  try {
    const { id, lineId } = req.params;
    const lines = await storage.getContractRateLines(id);
    if (!lines.some((l) => l.id === lineId)) return res.status(404).json({ message: "Rate line not found on this contract" });
    await storage.deleteContractRateLine(lineId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete rate line" });
  }
}

export async function listBillingLines(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    const lines = await storage.getContractBillingLines(id);
    res.json(lines);
  } catch (error: any) {
    console.error("Error fetching contract billing lines:", error);
    res.status(500).json({ message: "Failed to fetch billing lines" });
  }
}

export async function createBillingLine(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });

    const { description, lineType, rate, amount, currency, frequency, paidBy, isActive, sortOrder, notes } = req.body;
    if (!description || !description.trim()) {
      return res.status(400).json({ message: "Description is required" });
    }
    if (!lineType) {
      return res.status(400).json({ message: "Line type is required" });
    }
    // `paidBy === 'host_client'` only makes sense when the contract is for a host client
    if (paidBy === 'host_client' && !(contract as any).isForClient) {
      return res.status(400).json({ message: "Cannot bill the host client on a contract that isn't for a client" });
    }

    const line = await storage.createContractBillingLine({
      contractId: id,
      description: description.trim(),
      lineType,
      rate: (rate !== '' && rate !== null && rate !== undefined) ? String(rate) : null,
      amount: (amount !== '' && amount !== null && amount !== undefined) ? String(amount) : null,
      currency: currency || contract.currency,
      frequency: frequency || 'per_timesheet_period',
      paidBy: paidBy === 'host_client' ? 'host_client' : 'business',
      isActive: isActive ?? true,
      sortOrder: sortOrder ?? 0,
      notes: notes || null,
    });
    res.status(201).json(line);
  } catch (error: any) {
    console.error("Error creating contract billing line:", error);
    res.status(500).json({ message: "Failed to create billing line" });
  }
}

export async function replaceBillingLines(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    const lines = (req.body.lines || []).map((l: any, i: number) => ({ ...l, contractId: id, sortOrder: i }));
    const saved = await storage.replaceContractBillingLines(id, lines);
    res.json(saved);
  } catch (error: any) {
    console.error("Error replacing contract billing lines:", error);
    res.status(500).json({ message: "Failed to replace billing lines" });
  }
}

export async function updateBillingLine(req: any, res: Response) {
  try {
    const { id: contractRouteId, lineId } = req.params;
    if (!(await storage.getContractBillingLines(contractRouteId)).some((l) => l.id === lineId)) {
      return res.status(404).json({ message: "Line not found on this contract" });
    }
    const { id, contractId, createdAt, updatedAt, ...updates } = req.body;
    if (updates.paidBy === 'host_client') {
      const contract = await storage.getContract(contractRouteId);
      if (!contract || !(contract as any).isForClient) {
        return res.status(400).json({ message: "Cannot bill the host client on a contract that isn't for a client" });
      }
    }
    const line = await storage.updateContractBillingLine(lineId, updates);
    res.json(line);
  } catch (error: any) {
    console.error("Error updating billing line:", error);
    res.status(500).json({ message: "Failed to update billing line" });
  }
}

export async function deleteBillingLine(req: any, res: Response) {
  try {
    const { lineId } = req.params;
    if (!(await storage.getContractBillingLines(req.params.id)).some((l) => l.id === lineId)) {
      return res.status(404).json({ message: "Line not found on this contract" });
    }
    await storage.deleteContractBillingLine(lineId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete billing line" });
  }
}

// Remuneration Lines — SDP internal management (individual CRUD)
export async function listRemunerationLines(req: any, res: Response) {
  try {
    const { id } = req.params;
    const lines = await storage.getRemunerationLinesByContractId(id);
    res.json(lines);
  } catch (error: any) {
    res.status(500).json({ message: "Failed to fetch remuneration lines" });
  }
}

export async function createRemunerationLine(req: any, res: Response) {
  try {
    const { id } = req.params;
    const contract = await storage.getContract(id);
    if (!contract) return res.status(404).json({ message: "Contract not found" });
    const line = await storage.createRemunerationLine({ ...req.body, contractId: id });
    res.json(line);
  } catch (error: any) {
    res.status(500).json({ message: "Failed to create remuneration line" });
  }
}

export async function updateRemunerationLine(req: any, res: Response) {
  try {
    const { lineId } = req.params;
    if (!(await storage.getRemunerationLinesByContractId(req.params.id)).some((l) => l.id === lineId)) {
      return res.status(404).json({ message: "Line not found on this contract" });
    }
    const { id, contractId, createdAt, updatedAt, ...patch } = req.body;
    const line = await storage.updateRemunerationLine(lineId, patch);
    res.json(line);
  } catch (error: any) {
    console.error('Error updating remuneration line:', error);
    res.status(500).json({ message: "Failed to update remuneration line" });
  }
}

export async function deleteRemunerationLine(req: any, res: Response) {
  try {
    const { lineId } = req.params;
    if (!(await storage.getRemunerationLinesByContractId(req.params.id)).some((l) => l.id === lineId)) {
      return res.status(404).json({ message: "Line not found on this contract" });
    }
    await storage.deleteRemunerationLine(lineId);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ message: "Failed to delete remuneration line" });
  }
}
