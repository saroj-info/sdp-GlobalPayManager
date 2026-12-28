/** Shareholders, directors and tax advisors of a country's entity, their contacts and fees. */
import { handle } from "../../../middleware/errorHandler";
import { sendResult } from "../../../lib/result";
import * as service from "./service";

export const listParties = handle("Failed to fetch country parties", async (req, res) =>
  sendResult(res, await service.listParties({ params: req.params, query: req.query })));

export const createParty = handle("Failed to create country party", async (req, res) =>
  sendResult(res, await service.createParty({ params: req.params, body: req.body })));

export const getParty = handle("Failed to fetch country party", async (req, res) =>
  sendResult(res, await service.getParty({ params: req.params })));

export const updateParty = handle("Failed to update country party", async (req, res) =>
  sendResult(res, await service.updateParty({ params: req.params, body: req.body })));

export const deleteParty = handle("Failed to delete country party", async (req, res) =>
  sendResult(res, await service.deleteParty({ params: req.params })));

export const listContacts = handle("Failed to fetch party contacts", async (req, res) =>
  sendResult(res, await service.listContacts({ params: req.params })));

export const createContact = handle("Failed to create party contact", async (req, res) =>
  sendResult(res, await service.createContact({ params: req.params, body: req.body })));

export const updateContact = handle("Failed to update party contact", async (req, res) =>
  sendResult(res, await service.updateContact({ params: req.params, body: req.body })));

export const deleteContact = handle("Failed to delete party contact", async (req, res) =>
  sendResult(res, await service.deleteContact({ params: req.params })));

export const listFees = handle("Failed to fetch advisor fees", async (req, res) =>
  sendResult(res, await service.listFees({ params: req.params })));

export const createFee = handle("Failed to create advisor fee", async (req, res) =>
  sendResult(res, await service.createFee({ params: req.params, body: req.body })));

export const updateFee = handle("Failed to update advisor fee", async (req, res) =>
  sendResult(res, await service.updateFee({ params: req.params, body: req.body })));

export const deleteFee = handle("Failed to delete advisor fee", async (req, res) =>
  sendResult(res, await service.deleteFee({ params: req.params })));
