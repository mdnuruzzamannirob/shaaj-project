import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { AddressRequestError, listAddresses, removeAddress, saveAddress } from "./addresses.service.ts";
import { addressSchema } from "./schemas/address.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAddressesController(prisma: PrismaClient) {
  const pagination = searchablePagination.omit({ q: true });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const address = addressSchema.safeParse(request.body);
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      if (!address.success || !key.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await saveAddress(prisma, response.locals.addressActor, key.data, address.data, id.data));
      } catch (error) {
        if (!(error instanceof AddressRequestError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const handleListAddresses: RequestHandler = async (request, response) => {
    const query = pagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    response.json(await listAddresses(prisma, response.locals.addressActor.userId, query.data.page, query.data.limit));
  };

  const handleRemoveAddress: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      await removeAddress(prisma, response.locals.addressActor, id.data);
      response.json({ message: "Request accepted" });
    } catch (error) {
      if (!(error instanceof AddressRequestError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { listAddresses: handleListAddresses, removeAddress: handleRemoveAddress, write };
}
