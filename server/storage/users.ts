/** Users and SDP staff accounts. */
import { and, eq } from "drizzle-orm";
import { users, type UpsertUser, type User } from "@shared/schema";
import { db } from "../db";

// User operations (IMPORTANT: mandatory for Replit Auth)
export async function getUser(id: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user;
}

export async function getUserByEmail(email: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  return user;
}

export async function getUserByEmailVerificationToken(token: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(eq(users.emailVerificationToken, token));
  return user;
}

export async function getUsersByType(userType: string): Promise<User[]> {
  return await db.select().from(users).where(eq(users.userType, userType as any));
}

export async function upsertUser(userData: UpsertUser): Promise<User> {
  const [user] = await db
    .insert(users)
    .values(userData)
    .onConflictDoUpdate({
      target: users.id,
      set: {
        ...userData,
        updatedAt: new Date(),
      },
    })
    .returning();
  return user;
}

export async function createUser(userData: any): Promise<User> {
  const [user] = await db.insert(users).values(userData).returning();
  return user;
}

// SDP User Management
export async function getSdpUsers(): Promise<User[]> {
  return await db.select().from(users).where(eq(users.userType, 'sdp_internal'));
}

export async function getSdpUserById(id: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(
    and(
      eq(users.id, id),
      eq(users.userType, 'sdp_internal')
    )
  );
  return user;
}

export async function updateSdpUser(id: string, updates: any): Promise<User> {
  const [user] = await db
    .update(users)
    .set({
      ...updates,
      updatedAt: new Date(),
    })
    .where(eq(users.id, id))
    .returning();
  return user;
}

export async function getAllUsers(): Promise<User[]> {
  return await db.select().from(users);
}
