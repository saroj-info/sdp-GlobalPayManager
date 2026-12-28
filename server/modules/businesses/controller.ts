/** Customer businesses and their host clients. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const createBusiness = handle("Failed to create business", async (req, res) =>
  sendResult(res, await service.createBusiness({ actor: req.user, body: req.body })));

export const listBusinesses = handle("Failed to fetch businesses", async (req, res) =>
  sendResult(res, await service.listBusinesses({ actor: req.user, query: req.query })));

export const listHostClients = handle("Failed to fetch host clients", async (req, res) =>
  sendResult(res, await service.listHostClients({ actor: req.user })));

export const createHostClient = handle("Failed to create host client", async (req, res) =>
  sendResult(res, await service.createHostClient({ actor: req.user, body: req.body })));

export const getMyBusiness = handle("Failed to fetch business", async (req, res) =>
  sendResult(res, await service.getMyBusiness({ actor: req.user })));
