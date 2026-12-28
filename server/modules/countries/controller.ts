/** Countries and the SDP entity in each of them. */
import { handle } from "../../middleware/errorHandler";
import { sendResult } from "../../lib/result";
import * as service from "./service";

export const listCountriesForAdmin = handle("Failed to fetch countries", async (_req, res) =>
  sendResult(res, await service.listCountriesForAdmin()));

export const createCountry = handle("Failed to create country", async (req, res) =>
  sendResult(res, await service.createCountry({ body: req.body, actor: req.user })));

export const getCountry = handle("Failed to fetch country", async (req, res) =>
  sendResult(res, await service.getCountry({ params: req.params })));

export const updateCountry = handle("Failed to update country", async (req, res) =>
  sendResult(res, await service.updateCountry({ params: req.params, body: req.body })));

export const deactivateCountry = handle("Failed to deactivate country", async (req, res) =>
  sendResult(res, await service.deactivateCountry({ params: req.params })));

export const activateCountry = handle("Failed to reactivate country", async (req, res) =>
  sendResult(res, await service.activateCountry({ params: req.params })));

export const getCountryEntities = handle("Failed to fetch country entities", async (req, res) =>
  sendResult(res, await service.getCountryEntities({ params: req.params })));

export const updateCountryNotes = handle("Failed to update country notes", async (req, res) =>
  sendResult(res, await service.updateCountryNotes({ params: req.params, body: req.body })));

export const listCountries = handle("Failed to fetch countries", async (_req, res) =>
  sendResult(res, await service.listCountries()));

export const sendEntityInfo = handle("Failed to send entity information email", async (req, res) =>
  sendResult(res, await service.sendEntityInfo({ params: req.params, body: req.body, actor: req.user })));
