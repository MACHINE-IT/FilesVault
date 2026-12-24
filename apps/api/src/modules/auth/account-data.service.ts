import { Injectable } from '@nestjs/common';
import { FoldersService } from '../folders/folders.service.js';

/** One folder per category, in the order they appear. "custom" is left out: people add those themselves. */
const STARTER_FOLDERS = [
  { name: 'Medical', category: 'medical' },
  { name: 'Vehicle', category: 'vehicle' },
  { name: 'Property', category: 'property' },
  { name: 'Education', category: 'education' },
  { name: 'Finance', category: 'finance' },
  { name: 'Insurance', category: 'insurance' },
  { name: 'Personal', category: 'personal' },
] as const;

/**
 * What happens to a person's data when their account is created or deleted. Each feature module adds its
 * own step here (documents and reminders later), so nothing is left behind and nothing is forgotten.
 */
@Injectable()
export class AccountDataService {
  constructor(private readonly folders: FoldersService) {}

  /** Every new account starts with the starter folders. */
  async provision(userId: string): Promise<void> {
    for (const { name, category } of STARTER_FOLDERS) {
      await this.folders.create(userId, { name, parentId: null, category });
    }
  }

  async erase(userId: string): Promise<void> {
    await this.folders.eraseAll(userId);
  }
}
