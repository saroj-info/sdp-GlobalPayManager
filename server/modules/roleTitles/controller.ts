/** Role titles. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listRoleTitles = handle("Failed to fetch role titles", async (req, res) =>
  sendResult(res, await service.listRoleTitles({ actor: req.user })));

export const createRoleTitle = handle("Failed to create role title", async (req, res) =>
  sendResult(res, await service.createRoleTitle({ actor: req.user, body: req.body })));
