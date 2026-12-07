import { db } from './index.ts';
import { users, type UserRecord } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string): Promise<UserRecord> {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    if (!result[0]) {
      throw new Error('Failed to synchronize user record.');
    }
    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}
