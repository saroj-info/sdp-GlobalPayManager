/** Stripe client. Null when STRIPE_SECRET_KEY is not set. */
import Stripe from "stripe";

export const stripe: Stripe | null = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: "2023-10-16" as Stripe.LatestApiVersion })
  : null;
